package com.rahbar.ai.data.repository

import com.google.gson.Gson
import com.rahbar.ai.core.network.*
import com.rahbar.ai.core.security.SessionManager
import com.rahbar.ai.data.model.*
import kotlinx.coroutines.flow.Flow
import retrofit2.HttpException
import java.io.IOException

class RahbarRepository(
    private val apiFactory: ApiClientFactory,
    private val sessionManager: SessionManager,
    private val networkMonitor: NetworkMonitor
) {
    private val gson = Gson()
    private val sseClient: SseChatClient get() = apiFactory.createSseChatClient()
    private val api: RahbarApiService get() = apiFactory.createApiService()

    val isLoggedIn = sessionManager.isLoggedIn
    val isOnline = networkMonitor.isOnline

    fun getBackendUrl(): String = sessionManager.getBackendUrl()
    fun setBackendUrl(url: String) = sessionManager.setBackendUrl(url)
    fun getSavedEmail(): String? = sessionManager.getSavedEmail()

    private suspend fun <T> safeCall(block: suspend () -> T): Result<T> {
        if (!networkMonitor.isOnline.value) {
            return Result.failure(IOException("You are offline. Check your internet connection."))
        }
        return try {
            Result.success(block())
        } catch (e: HttpException) {
            val raw = e.response()?.errorBody()?.string()
            val parsed = try {
                gson.fromJson(raw, ApiErrorResponse::class.java)?.error
            } catch (_: Exception) {
                null
            }
            Result.failure(Exception(parsed ?: "Server error (${e.code()})"))
        } catch (e: IOException) {
            Result.failure(IOException("Network unreachable: ${e.message ?: "connection failed"}"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // ─── Auth ─────────────────────────────────────────────────────────────────
    suspend fun login(email: String, fullName: String?): Result<LoginResponse> = safeCall {
        val res = api.login(LoginRequest(email.trim(), fullName?.trim()?.takeIf { it.isNotEmpty() }))
        sessionManager.saveSession(res.token, res.profile.email)
        res
    }

    suspend fun logout(): Result<Unit> = safeCall {
        try {
            api.logout()
        } finally {
            sessionManager.clearSession()
        }
    }

    fun clearLocalSession() = sessionManager.clearSession()

    suspend fun getSession() = safeCall { api.getSession() }
    suspend fun updateProfile(req: ProfileUpdateRequest) = safeCall { api.updateProfile(req) }
    suspend fun updatePreferences(req: PreferencesUpdateRequest) = safeCall { api.updatePreferences(req) }

    // ─── Chat & Models ────────────────────────────────────────────────────────
    suspend fun getModels() = safeCall { api.getModels().models }
    suspend fun getConversations(projectId: String? = null, q: String? = null) = safeCall {
        api.getConversations(projectId, q).conversations
    }
    suspend fun createConversation(title: String? = null, projectId: String? = null, modelId: String? = null) = safeCall {
        api.createConversation(CreateConversationRequest(title, projectId, modelId)).conversation
    }
    suspend fun getConversationDetail(id: String) = safeCall { api.getConversationDetail(id) }
    suspend fun renameConversation(id: String, title: String) = safeCall {
        api.updateConversation(id, UpdateConversationRequest(title = title)).conversation
    }
    suspend fun updateConversationModel(id: String, modelId: String) = safeCall {
        api.updateConversation(id, UpdateConversationRequest(modelId = modelId)).conversation
    }
    suspend fun deleteConversation(id: String) = safeCall { api.deleteConversation(id) }

    fun streamChat(payload: StreamChatPayload): Flow<ChatStreamEvent> = sseClient.streamChat(payload)

    // ─── Files ────────────────────────────────────────────────────────────────
    suspend fun getFiles(q: String? = null) = safeCall { api.getFiles(q).files }
    suspend fun uploadFile(
        fileName: String,
        mimeType: String,
        base64Data: String,
        folder: String = "android-uploads",
        projectId: String? = null
    ) = safeCall {
        api.uploadFile(UploadFileRequest(fileName, mimeType, base64Data, folder, projectId)).file
    }

    // ─── Agents & Master Orchestrator ─────────────────────────────────────────
    suspend fun getAgentsOverview() = safeCall { api.getAgents() }
    suspend fun updateAgent(id: String, req: UpdateAgentRequest) = safeCall { api.updateAgent(id, req).agent }
    suspend fun orchestrate(
        instruction: String,
        projectId: String? = null,
        agentSlug: String? = null,
        priority: String? = null
    ) = safeCall {
        api.orchestrate(OrchestrateRequest(instruction, projectId, agentSlug, priority))
    }

    // ─── Tasks & Automation ───────────────────────────────────────────────────
    suspend fun getTasksOverview() = safeCall { api.getTasksOverview() }
    suspend fun createTask(req: CreateTaskRequest) = safeCall { api.createTask(req).task }
    suspend fun approveTask(id: String) = safeCall { api.approveTask(id).task }
    suspend fun rejectTask(id: String) = safeCall { api.rejectTask(id).task }
    suspend fun cancelTask(id: String) = safeCall { api.cancelTask(id).task }
    suspend fun retryTask(id: String) = safeCall { api.retryTask(id) }
    suspend fun createScheduledTask(req: CreateScheduledTaskRequest) = safeCall {
        api.createScheduledTask(req).scheduledTask
    }
    suspend fun toggleScheduledTask(id: String) = safeCall { api.toggleScheduledTask(id).scheduledTask }
    suspend fun deleteScheduledTask(id: String) = safeCall { api.deleteScheduledTask(id) }

    // ─── Projects, Research, Creative, Social, Notifications, Settings ────────
    suspend fun getProjects() = safeCall { api.getProjects().projects }
    suspend fun createProject(name: String, description: String, systemContext: String) = safeCall {
        api.createProject(CreateProjectRequest(name, description, systemContext)).project
    }
    suspend fun deleteProject(id: String) = safeCall { api.deleteProject(id) }

    suspend fun getResearchSessions() = safeCall { api.getResearchSessions().sessions }
    suspend fun runResearch(query: String, mode: String, projectId: String? = null) = safeCall {
        api.runResearch(RunResearchRequest(query, mode, projectId)).session
    }
    suspend fun updateResearchNotes(id: String, notes: String) = safeCall {
        api.updateResearchNotes(id, UpdateResearchNotesRequest(notes)).session
    }

    suspend fun getCreativeJobs() = safeCall { api.getCreativeJobs().jobs }
    suspend fun createCreativeJob(modality: String, subType: String, prompt: String) = safeCall {
        api.createCreativeJob(CreateCreativeJobRequest(modality, subType, prompt)).job
    }

    suspend fun getSocialDrafts() = safeCall { api.getSocialDrafts().drafts }
    suspend fun generateSocialDraft(platform: String, topic: String) = safeCall {
        api.generateSocialDraft(GenerateSocialDraftRequest(platform, topic)).draft
    }
    suspend fun publishSocialDraft(id: String) = safeCall { api.publishSocialDraft(id).draft }

    suspend fun getConnectedApps() = safeCall { api.getConnectedApps().accounts }
    suspend fun getNotifications() = safeCall { api.getNotifications().notifications }
    suspend fun markAllNotificationsRead() = safeCall { api.markAllNotificationsRead() }
    suspend fun getMemories() = safeCall { api.getMemories().memories }
    suspend fun addMemory(category: String, content: String) = safeCall {
        api.addMemory(AddMemoryRequest(category, content)).memory
    }
    suspend fun deleteMemory(id: String) = safeCall { api.deleteMemory(id) }
    suspend fun getAnalytics() = safeCall { api.getAnalytics().usage }
}
