package com.rahbar.ai.core.network

import com.google.gson.Gson
import com.google.gson.JsonObject
import com.rahbar.ai.core.security.SessionManager
import com.rahbar.ai.data.model.ChatMessage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.flowOn
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.BufferedReader
import java.io.InputStreamReader

sealed interface ChatStreamEvent {
    data class Meta(val messageId: String, val modelId: String) : ChatStreamEvent
    data class Chunk(val text: String) : ChatStreamEvent
    data class Done(val message: ChatMessage) : ChatStreamEvent
    data class Error(val message: String) : ChatStreamEvent
}

data class StreamChatPayload(
    val conversationId: String,
    val message: String,
    val modelId: String,
    val regenerateFromMessageId: String? = null,
    val attachmentIds: List<String> = emptyList()
)

class SseChatClient(
    private val okHttpClient: OkHttpClient,
    private val sessionManager: SessionManager,
    private val gson: Gson
) {
    fun streamChat(payload: StreamChatPayload): Flow<ChatStreamEvent> = callbackFlow {
        val url = "${sessionManager.getBackendUrl()}api/v1/chat/stream"
        val jsonBody = gson.toJson(payload)
        val request = Request.Builder()
            .url(url)
            .post(jsonBody.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .header("Accept", "text/event-stream")
            .build()

        val call = okHttpClient.newCall(request)

        try {
            val response = call.execute()
            if (!response.isSuccessful) {
                val errBody = response.body?.string() ?: "HTTP ${response.code}"
                trySend(ChatStreamEvent.Error("Stream error (${response.code}): $errBody"))
                close()
                return@callbackFlow
            }

            val bodyStream = response.body?.byteStream()
            if (bodyStream == null) {
                trySend(ChatStreamEvent.Error("Empty response stream."))
                close()
                return@callbackFlow
            }

            BufferedReader(InputStreamReader(bodyStream)).use { reader ->
                var line: String?
                while (reader.readLine().also { line = it } != null) {
                    val current = line ?: continue
                    if (!current.startsWith("data: ")) continue
                    val rawJson = current.removePrefix("data: ").trim()
                    if (rawJson.isEmpty()) continue

                    try {
                        val obj = gson.fromJson(rawJson, JsonObject::class.java)
                        when (obj.get("type")?.asString) {
                            "meta" -> {
                                trySend(
                                    ChatStreamEvent.Meta(
                                        messageId = obj.get("messageId")?.asString ?: "",
                                        modelId = obj.get("modelId")?.asString ?: payload.modelId
                                    )
                                )
                            }
                            "chunk" -> {
                                val text = obj.get("text")?.asString ?: ""
                                if (text.isNotEmpty()) {
                                    trySend(ChatStreamEvent.Chunk(text))
                                }
                            }
                            "done" -> {
                                val msgObj = obj.getAsJsonObject("message")
                                if (msgObj != null) {
                                    val msg = gson.fromJson(msgObj, ChatMessage::class.java)
                                    trySend(ChatStreamEvent.Done(msg))
                                }
                            }
                            "error" -> {
                                val errMsg = obj.get("error")?.asString ?: "Unknown stream error"
                                trySend(ChatStreamEvent.Error(errMsg))
                            }
                        }
                    } catch (_: Exception) {
                        // Ignore malformed SSE event line
                    }
                }
            }
            close()
        } catch (e: Exception) {
            if (!call.isCanceled()) {
                trySend(ChatStreamEvent.Error(e.message ?: "Network stream interrupted"))
            }
            close()
        }

        awaitClose {
            call.cancel()
        }
    }.flowOn(Dispatchers.IO)
}
