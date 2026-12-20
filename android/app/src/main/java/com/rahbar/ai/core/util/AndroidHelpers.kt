package com.rahbar.ai.core.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.speech.RecognizerIntent
import android.util.Base64
import java.util.Locale

data class EncodedAttachment(
    val fileName: String,
    val mimeType: String,
    val base64Data: String
)

object AndroidHelpers {

    fun readUriAsBase64(context: Context, uri: Uri): EncodedAttachment? {
        return try {
            val resolver = context.contentResolver
            val mimeType = resolver.getType(uri) ?: "application/octet-stream"
            var fileName = "attachment"
            resolver.query(uri, null, null, null, null)?.use { cursor ->
                val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (nameIndex >= 0 && cursor.moveToFirst()) {
                    fileName = cursor.getString(nameIndex) ?: "attachment"
                }
            }
            val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
            if (bytes.size > 10 * 1024 * 1024) {
                return null // 10MB safety guard
            }
            val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            EncodedAttachment(fileName = fileName, mimeType = mimeType, base64Data = b64)
        } catch (_: Exception) {
            null
        }
    }

    fun createSpeechIntent(prompt: String = "Speak a command for RAHBAR AI"): Intent {
        return Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(
                RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
            )
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
            putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
        }
    }
}
