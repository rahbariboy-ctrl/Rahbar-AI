package com.rahbar.ai.core.network

import com.rahbar.ai.data.model.*
import retrofit2.http.*

interface RahbarApiService {

    // ─── Auth & Session ───────────────────────────────────────────────────────
    @POST("api/v1/auth/login")
    suspend fun login(@Body body: LoginRequest): LoginResponse

    @POST("api/v1/auth/logout")
    suspend fun logout(): OkResponse

    @GET("api/v1/auth/session")
    suspend fun getSession(): SessionResponse

    @PATCH("api/v1/auth/profile")
    suspend fun updateProfile(@Body body: ProfileUpdateRequest): ProfileResponse

    @PATCH("api/v1/auth/preferences")
    suspend fun updatePreferences(@Body body: PreferencesUpdateRequest): PreferencesResponse

    // ─── AI Chat & Models ─────────────────────────────────────────────────────
    @GET("api/v1/chat/models")
    suspend fun getModels(): ModelsResponse

    @GET("api/v1/chat/conversations")
    suspend fun getConversations(
        @Query("projectId") projectId: String? = null,
        @Query("q") query: String? = null
    ): ConversationsResponse

    @POST("api/v1/chat/conversations")
    suspend fun createConversation(@Body body: CreateConversationRequest): ConversationResponse

    @GET("api/v1/chat/conversations/{id}")
    suspend fun getConversationDetail(@Path("id") id: String): ConversationDetailResponse

    @PATCH("api/v1/chat/conversations/{id}")
    suspend fun updateConversation(
        @Path("id") id: String,
        @Body body: UpdateConversationRequest
    ): ConversationResponse

    @DELETE("api/v1/chat/conversations/{id}")
    suspend fun deleteConversation(@Path("id") id: String): OkResponse

    // ─── Agents & Orchestrator ────────────────────────────────────────────────
    @GET("api/v1/agents")
    suspend fun getAgents(): AgentsOverviewResponse

    @PATCH("api/v1/agents/{id}")
    suspend fun updateAgent(
        @Path("id") id: String,
        @Body body: UpdateAgentRequest
    ): AgentResponse

    @POST("api/v1/agents/orchestrate")
    suspend fun orchestrate(@Body body: OrchestrateRequest): OrchestrateResponse

    // ─── Tasks & Automation ───────────────────────────────────────────────────
    @GET("api/v1/tasks")
    suspend fun getTasksOverview(): TasksOverviewResponse

    @POST("api/v1/tasks")
    suspend fun createTask(@Body body: CreateTaskRequest): TaskResponse

    @POST("api/v1/tasks/{id}/approve")
    suspend fun approveTask(@Path("id") id: String): TaskResponse

    @POST("api/v1/tasks/{id}/reject")
    suspend fun rejectTask(@Path("id") id: String): TaskResponse

    @POST("api/v1/tasks/{id}/cancel")
    suspend fun cancelTask(@Path("id") id: String): TaskResponse

    @POST("api/v1/tasks/{id}/retry")
    suspend fun retryTask(@Path("id") id: String): OrchestrateResponse

    @POST("api/v1/tasks/scheduled")
    suspend fun createScheduledTask(@Body body: CreateScheduledTaskRequest): ScheduledTaskResponse

    @PATCH("api/v1/tasks/scheduled/{id}/toggle")
    suspend fun toggleScheduledTask(@Path("id") id: String): ScheduledTaskResponse

    @DELETE("api/v1/tasks/scheduled/{id}")
    suspend fun deleteScheduledTask(@Path("id") id: String): OkResponse

    // ─── Projects, Files, Research, Creative, Social, Notifications ───────────
    @GET("api/v1/workspace/projects")
    suspend fun getProjects(): ProjectsResponse

    @POST("api/v1/workspace/projects")
    suspend fun createProject(@Body body: CreateProjectRequest): ProjectResponse

    @DELETE("api/v1/workspace/projects/{id}")
    suspend fun deleteProject(@Path("id") id: String): OkResponse

    @GET("api/v1/workspace/files")
    suspend fun getFiles(@Query("q") query: String? = null): FilesResponse

    @POST("api/v1/workspace/files/upload")
    suspend fun uploadFile(@Body body: UploadFileRequest): FileResponse

    @DELETE("api/v1/workspace/files/{id}")
    suspend fun deleteFile(@Path("id") id: String): OkResponse

    @GET("api/v1/workspace/research")
    suspend fun getResearchSessions(): ResearchSessionsResponse

    @POST("api/v1/workspace/research")
    suspend fun runResearch(@Body body: RunResearchRequest): ResearchSessionResponse

    @PATCH("api/v1/workspace/research/{id}/notes")
    suspend fun updateResearchNotes(
        @Path("id") id: String,
        @Body body: UpdateResearchNotesRequest
    ): ResearchSessionResponse

    @GET("api/v1/workspace/creative")
    suspend fun getCreativeJobs(): CreativeJobsResponse

    @POST("api/v1/workspace/creative")
    suspend fun createCreativeJob(@Body body: CreateCreativeJobRequest): CreativeJobResponse

    @GET("api/v1/workspace/social")
    suspend fun getSocialDrafts(): SocialDraftsResponse

    @POST("api/v1/workspace/social/generate")
    suspend fun generateSocialDraft(@Body body: GenerateSocialDraftRequest): SocialDraftResponse

    @POST("api/v1/workspace/social/{id}/publish")
    suspend fun publishSocialDraft(@Path("id") id: String): SocialDraftResponse

    @GET("api/v1/workspace/connected-apps")
    suspend fun getConnectedApps(): ConnectedAppsResponse

    @GET("api/v1/workspace/notifications")
    suspend fun getNotifications(): NotificationsResponse

    @POST("api/v1/workspace/notifications/read-all")
    suspend fun markAllNotificationsRead(): OkResponse

    @GET("api/v1/workspace/memory")
    suspend fun getMemories(): MemoriesResponse

    @POST("api/v1/workspace/memory")
    suspend fun addMemory(@Body body: AddMemoryRequest): MemoryResponse

    @DELETE("api/v1/workspace/memory/{id}")
    suspend fun deleteMemory(@Path("id") id: String): OkResponse

    @GET("api/v1/workspace/analytics")
    suspend fun getAnalytics(): AnalyticsResponse
}
