package com.rahbar.ai.data.model

data class UserProfile(
    val id: String,
    val email: String,
    val fullName: String,
    val avatarUrl: String,
    val role: String,
    val timezone: String,
    val language: String,
    val createdAt: String,
    val updatedAt: String
)

data class UserPreferences(
    val id: String,
    val userId: String,
    val theme: String,
    val defaultModel: String,
    val requireApprovalForExternal: Boolean,
    val memoryEnabled: Boolean,
    val notificationsEnabled: Boolean,
    val sidebarCollapsed: Boolean,
    val updatedAt: String
)

data class ConfiguredModelInfo(
    val id: String,
    val label: String,
    val provider: String,
    val providerName: String,
    val tier: String,
    val supportsStreaming: Boolean,
    val supportsMultimodal: Boolean,
    val supportsSearchGrounding: Boolean
)

data class ProviderStatus(
    val key: String,
    val name: String,
    val configured: Boolean,
    val statusLabel: String
)

data class SystemCapabilities(
    val configuredModels: List<ConfiguredModelInfo>,
    val providers: List<ProviderStatus>,
    val databaseMode: String,
    val supabaseConfigured: Boolean
)

data class LoginRequest(
    val email: String,
    val fullName: String? = null
)

data class LoginResponse(
    val profile: UserProfile,
    val preferences: UserPreferences?,
    val token: String,
    val capabilities: SystemCapabilities
)

data class SessionResponse(
    val profile: UserProfile,
    val preferences: UserPreferences?,
    val capabilities: SystemCapabilities
)

data class ProfileUpdateRequest(
    val fullName: String? = null,
    val timezone: String? = null,
    val language: String? = null
)

data class ProfileResponse(val profile: UserProfile)

data class PreferencesUpdateRequest(
    val theme: String? = null,
    val defaultModel: String? = null,
    val requireApprovalForExternal: Boolean? = null,
    val memoryEnabled: Boolean? = null,
    val notificationsEnabled: Boolean? = null
)

data class PreferencesResponse(val preferences: UserPreferences)

data class ModelsResponse(val models: List<ConfiguredModelInfo>)

data class Project(
    val id: String,
    val userId: String,
    val name: String,
    val description: String,
    val status: String,
    val color: String,
    val systemContext: String,
    val createdAt: String,
    val updatedAt: String
)

data class ProjectsResponse(val projects: List<Project>)
data class ProjectResponse(val project: Project)
data class CreateProjectRequest(
    val name: String,
    val description: String = "",
    val systemContext: String = ""
)

data class ChatAttachment(
    val id: String,
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long,
    val fileAssetId: String? = null
)

data class Conversation(
    val id: String,
    val userId: String,
    val projectId: String?,
    val title: String,
    val modelId: String,
    val memoryEnabled: Boolean,
    val lastMessageAt: String,
    val createdAt: String,
    val updatedAt: String
)

data class ConversationsResponse(val conversations: List<Conversation>)
data class ConversationResponse(val conversation: Conversation)
data class ConversationDetailResponse(
    val conversation: Conversation,
    val messages: List<ChatMessage>
)

data class CreateConversationRequest(
    val title: String? = null,
    val projectId: String? = null,
    val modelId: String? = null
)

data class UpdateConversationRequest(
    val title: String? = null,
    val projectId: String? = null,
    val modelId: String? = null,
    val memoryEnabled: Boolean? = null
)

data class ChatMessage(
    val id: String,
    val conversationId: String,
    val userId: String,
    val role: String,
    val content: String,
    val modelId: String? = null,
    val provider: String? = null,
    val attachments: List<ChatAttachment> = emptyList(),
    val tokensUsed: Int = 0,
    val latencyMs: Long = 0,
    val createdAt: String
)

data class MediaAsset(
    val id: String,
    val userId: String,
    val projectId: String?,
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long,
    val folder: String,
    val mediaKind: String,
    val storagePath: String,
    val createdAt: String
)

data class FilesResponse(val files: List<MediaAsset>)
data class FileResponse(val file: MediaAsset)
data class UploadFileRequest(
    val fileName: String,
    val mimeType: String,
    val base64Data: String,
    val folder: String = "android-uploads",
    val projectId: String? = null
)

data class AgentConfig(
    val id: String,
    val userId: String,
    val slug: String,
    val name: String,
    val specialty: String,
    val description: String,
    val systemInstructions: String,
    val allowedTools: List<String>,
    val preferredModel: String,
    val status: String,
    val isEnabled: Boolean,
    val createdAt: String,
    val updatedAt: String
)

data class ToolDescriptor(
    val name: String,
    val description: String,
    val sensitive: Boolean
)

data class ToolCallRecord(
    val toolName: String,
    val status: String,
    val error: String? = null
)

data class AgentRun(
    val id: String,
    val userId: String,
    val agentId: String,
    val agentName: String,
    val taskId: String?,
    val status: String,
    val inputPrompt: String,
    val outputSummary: String?,
    val toolCalls: List<ToolCallRecord> = emptyList(),
    val modelUsed: String,
    val tokensUsed: Int,
    val durationMs: Long,
    val errorMessage: String?,
    val createdAt: String
)

data class AgentsOverviewResponse(
    val agents: List<AgentConfig>,
    val runs: List<AgentRun>,
    val tools: List<ToolDescriptor>
)

data class AgentResponse(val agent: AgentConfig)

data class UpdateAgentRequest(
    val systemInstructions: String? = null,
    val preferredModel: String? = null,
    val isEnabled: Boolean? = null
)

data class OrchestrateRequest(
    val instruction: String,
    val projectId: String? = null,
    val agentSlug: String? = null,
    val priority: String? = null
)

data class OrchestrateResponse(
    val task: TaskItem,
    val run: AgentRun
)

data class TaskPlanStep(
    val stepNumber: Int,
    val title: String,
    val toolName: String?,
    val requiresApproval: Boolean,
    val status: String,
    val output: String? = null
)

data class TaskItem(
    val id: String,
    val userId: String,
    val projectId: String?,
    val agentId: String?,
    val title: String,
    val instruction: String,
    val intent: String,
    val priority: String,
    val status: String,
    val planSteps: List<TaskPlanStep> = emptyList(),
    val resultSummary: String?,
    val verificationNotes: String?,
    val errorMessage: String?,
    val requiresApproval: Boolean,
    val createdAt: String,
    val updatedAt: String
)

data class ScheduledTask(
    val id: String,
    val userId: String,
    val projectId: String?,
    val title: String,
    val instruction: String,
    val scheduleType: String,
    val cronExpression: String?,
    val timezone: String,
    val priority: String,
    val isPaused: Boolean,
    val nextRunAt: String?,
    val lastRunAt: String?,
    val lastStatus: String?,
    val runCount: Int,
    val createdAt: String,
    val updatedAt: String
)

data class TaskApproval(
    val id: String,
    val userId: String,
    val taskId: String,
    val actionType: String,
    val summary: String,
    val decision: String,
    val decidedAt: String?,
    val createdAt: String
)

data class TasksOverviewResponse(
    val tasks: List<TaskItem>,
    val scheduledTasks: List<ScheduledTask>,
    val approvals: List<TaskApproval>
)

data class TaskResponse(val task: TaskItem)
data class ScheduledTaskResponse(val scheduledTask: ScheduledTask)

data class CreateTaskRequest(
    val title: String,
    val instruction: String,
    val projectId: String? = null,
    val priority: String = "medium",
    val runImmediately: Boolean = false
)

data class CreateScheduledTaskRequest(
    val title: String,
    val instruction: String,
    val scheduleType: String,
    val cronExpression: String? = null,
    val timezone: String = "UTC",
    val priority: String = "medium"
)

data class ResearchSource(
    val title: String,
    val uri: String,
    val snippet: String? = null
)

data class ResearchSession(
    val id: String,
    val userId: String,
    val projectId: String?,
    val query: String,
    val mode: String,
    val analysisMarkdown: String,
    val sources: List<ResearchSource>,
    val citations: List<String>,
    val notes: String,
    val modelUsed: String,
    val createdAt: String
)

data class ResearchSessionsResponse(val sessions: List<ResearchSession>)
data class ResearchSessionResponse(val session: ResearchSession)
data class RunResearchRequest(
    val query: String,
    val mode: String = "web",
    val projectId: String? = null
)
data class UpdateResearchNotesRequest(val notes: String)

data class CreativeJob(
    val id: String,
    val userId: String,
    val modality: String,
    val subType: String,
    val prompt: String,
    val generatedBrief: String,
    val status: String,
    val providerRequired: String,
    val outputUrl: String?,
    val createdAt: String
)

data class CreativeJobsResponse(val jobs: List<CreativeJob>)
data class CreativeJobResponse(val job: CreativeJob)
data class CreateCreativeJobRequest(
    val modality: String,
    val subType: String,
    val prompt: String
)

data class SocialDraft(
    val id: String,
    val userId: String,
    val platform: String,
    val title: String,
    val caption: String,
    val hashtags: List<String>,
    val scheduledFor: String?,
    val status: String,
    val createdAt: String
)

data class SocialDraftsResponse(val drafts: List<SocialDraft>)
data class SocialDraftResponse(val draft: SocialDraft)
data class GenerateSocialDraftRequest(
    val platform: String,
    val topic: String,
    val scheduledFor: String? = null
)

data class ConnectedAccount(
    val id: String,
    val userId: String,
    val providerKey: String,
    val providerName: String,
    val category: String,
    val status: String,
    val accountLabel: String?,
    val scopes: List<String>,
    val details: String,
    val lastVerifiedAt: String?
)

data class ConnectedAppsResponse(val accounts: List<ConnectedAccount>)

data class NotificationItem(
    val id: String,
    val userId: String,
    val title: String,
    val message: String,
    val severity: String,
    val isRead: Boolean,
    val createdAt: String
)

data class NotificationsResponse(val notifications: List<NotificationItem>)

data class MemoryItem(
    val id: String,
    val userId: String,
    val projectId: String?,
    val category: String,
    val content: String,
    val source: String,
    val createdAt: String
)

data class MemoriesResponse(val memories: List<MemoryItem>)
data class MemoryResponse(val memory: MemoryItem)
data class AddMemoryRequest(val category: String, val content: String)

data class ApiUsageRecord(
    val id: String,
    val provider: String,
    val modelId: String,
    val operation: String,
    val totalTokens: Int,
    val estimatedCostUsd: Double,
    val latencyMs: Long,
    val status: String,
    val createdAt: String
)

data class AnalyticsResponse(
    val usage: List<ApiUsageRecord>
)

data class OkResponse(val ok: Boolean)
data class ApiErrorResponse(val error: String)
