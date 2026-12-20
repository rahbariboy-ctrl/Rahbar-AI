package com.rahbar.ai.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.rahbar.ai.core.network.ChatStreamEvent
import com.rahbar.ai.core.network.StreamChatPayload
import com.rahbar.ai.data.model.*
import com.rahbar.ai.data.repository.RahbarRepository
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

class RahbarViewModelFactory(
    private val repository: RahbarRepository
) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        return when {
            modelClass.isAssignableFrom(AuthViewModel::class.java) -> AuthViewModel(repository) as T
            modelClass.isAssignableFrom(HomeViewModel::class.java) -> HomeViewModel(repository) as T
            modelClass.isAssignableFrom(ChatViewModel::class.java) -> ChatViewModel(repository) as T
            modelClass.isAssignableFrom(AgentsViewModel::class.java) -> AgentsViewModel(repository) as T
            modelClass.isAssignableFrom(AutomationViewModel::class.java) -> AutomationViewModel(repository) as T
            modelClass.isAssignableFrom(WorkspaceModulesViewModel::class.java) -> WorkspaceModulesViewModel(repository) as T
            else -> throw IllegalArgumentException("Unknown ViewModel class: ${modelClass.name}")
        }
    }
}

// ─── Auth ViewModel ───────────────────────────────────────────────────────────

data class AuthUiState(
    val isLoading: Boolean = true,
    val isAuthenticated: Boolean = false,
    val profile: UserProfile? = null,
    val preferences: UserPreferences? = null,
    val capabilities: SystemCapabilities? = null,
    val error: String? = null
)

class AuthViewModel(private val repository: RahbarRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()
    val isOnline: StateFlow<Boolean> = repository.isOnline

    init {
        viewModelScope.launch {
            repository.isLoggedIn.collect { loggedIn ->
                if (!loggedIn) {
                    _uiState.update {
                        it.copy(isLoading = false, isAuthenticated = false, profile = null)
                    }
                }
            }
        }
        restoreSession()
    }

    fun getDefaultEmail(): String = repository.getSavedEmail() ?: "rahbarislambihari@gmail.com"
    fun getBackendUrl(): String = repository.getBackendUrl()

    fun restoreSession() {
        viewModelScope.launch {
            if (!repository.isLoggedIn.value) {
                _uiState.update { it.copy(isLoading = false, isAuthenticated = false) }
                return@launch
            }
            _uiState.update { it.copy(isLoading = true, error = null) }
            repository.getSession().fold(
                onSuccess = { res ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            isAuthenticated = true,
                            profile = res.profile,
                            preferences = res.preferences,
                            capabilities = res.capabilities
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(isLoading = false, isAuthenticated = false, error = err.message)
                    }
                }
            )
        }
    }

    fun signIn(email: String, fullName: String, backendUrl: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            if (backendUrl.isNotBlank()) {
                repository.setBackendUrl(backendUrl)
            }
            repository.login(email, fullName).fold(
                onSuccess = { res ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            isAuthenticated = true,
                            profile = res.profile,
                            preferences = res.preferences,
                            capabilities = res.capabilities
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(isLoading = false, isAuthenticated = false, error = err.message)
                    }
                }
            )
        }
    }

    fun signOut() {
        viewModelScope.launch {
            repository.logout()
            _uiState.update {
                AuthUiState(isLoading = false, isAuthenticated = false)
            }
        }
    }
}

// ─── Home Dashboard ViewModel ─────────────────────────────────────────────────

data class HomeUiState(
    val loading: Boolean = false,
    val executingCommand: Boolean = false,
    val uploadingFile: Boolean = false,
    val conversations: List<Conversation> = emptyList(),
    val tasks: List<TaskItem> = emptyList(),
    val scheduledTasks: List<ScheduledTask> = emptyList(),
    val usage: List<ApiUsageRecord> = emptyList(),
    val notifications: List<NotificationItem> = emptyList(),
    val attachedFiles: List<MediaAsset> = emptyList(),
    val error: String? = null
)

class HomeViewModel(private val repository: RahbarRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(HomeUiState())
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()

    fun refresh() {
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, error = null) }
            val convs = repository.getConversations().getOrNull().orEmpty()
            val tasksRes = repository.getTasksOverview().getOrNull()
            val usage = repository.getAnalytics().getOrNull().orEmpty()
            val notifs = repository.getNotifications().getOrNull().orEmpty()
            _uiState.update {
                it.copy(
                    loading = false,
                    conversations = convs,
                    tasks = tasksRes?.tasks.orEmpty(),
                    scheduledTasks = tasksRes?.scheduledTasks.orEmpty(),
                    usage = usage,
                    notifications = notifs
                )
            }
        }
    }

    fun attachFile(fileName: String, mimeType: String, base64Data: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(uploadingFile = true, error = null) }
            repository.uploadFile(fileName, mimeType, base64Data, "android-commands").fold(
                onSuccess = { asset ->
                    _uiState.update {
                        it.copy(uploadingFile = false, attachedFiles = it.attachedFiles + asset)
                    }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(uploadingFile = false, error = err.message) }
                }
            )
        }
    }

    fun removeAttachment(id: String) {
        _uiState.update {
            it.copy(attachedFiles = it.attachedFiles.filterNot { f -> f.id == id })
        }
    }

    fun consumeAttachments(): List<MediaAsset> {
        val current = _uiState.value.attachedFiles
        if (current.isNotEmpty()) {
            _uiState.update { it.copy(attachedFiles = emptyList()) }
        }
        return current
    }

    fun executeMasterCommand(instruction: String, onCompleted: () -> Unit = {}) {
        viewModelScope.launch {
            _uiState.update { it.copy(executingCommand = true, error = null) }
            repository.orchestrate(instruction).fold(
                onSuccess = {
                    _uiState.update { it.copy(executingCommand = false, attachedFiles = emptyList()) }
                    refresh()
                    onCompleted()
                },
                onFailure = { err ->
                    _uiState.update { it.copy(executingCommand = false, error = err.message) }
                }
            )
        }
    }

    fun approveTask(taskId: String) {
        viewModelScope.launch {
            repository.approveTask(taskId)
            refresh()
        }
    }
}

// ─── AI Chat ViewModel (Streaming + Attachments + Model Selection) ─────────────

data class ChatUiState(
    val loading: Boolean = false,
    val streaming: Boolean = false,
    val streamBuffer: String = "",
    val conversations: List<Conversation> = emptyList(),
    val activeConversation: Conversation? = null,
    val messages: List<ChatMessage> = emptyList(),
    val models: List<ConfiguredModelInfo> = emptyList(),
    val selectedModelId: String = "gemini-4-hydrogen",
    val attachments: List<MediaAsset> = emptyList(),
    val uploading: Boolean = false,
    val searchQuery: String = "",
    val error: String? = null
)

class ChatViewModel(private val repository: RahbarRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(ChatUiState())
    val uiState: StateFlow<ChatUiState> = _uiState.asStateFlow()
    private var streamJob: Job? = null

    fun loadInitial(preferredConversationId: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, error = null) }
            val models = repository.getModels().getOrNull().orEmpty()
            val convs = repository.getConversations().getOrNull().orEmpty()
            val chosenModel = models.firstOrNull()?.id ?: _uiState.value.selectedModelId

            _uiState.update {
                it.copy(
                    loading = false,
                    models = models,
                    selectedModelId = chosenModel,
                    conversations = convs
                )
            }

            val targetId = preferredConversationId ?: convs.firstOrNull()?.id
            if (targetId != null) {
                openConversation(targetId)
            }
        }
    }

    fun searchConversations(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
        viewModelScope.launch {
            repository.getConversations(q = query.takeIf { it.isNotBlank() }).onSuccess { list ->
                _uiState.update { it.copy(conversations = list) }
            }
        }
    }

    fun openConversation(id: String) {
        viewModelScope.launch {
            repository.getConversationDetail(id).fold(
                onSuccess = { detail ->
                    _uiState.update {
                        it.copy(
                            activeConversation = detail.conversation,
                            messages = detail.messages,
                            selectedModelId = detail.conversation.modelId,
                            error = null
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(error = err.message) }
                }
            )
        }
    }

    fun newConversation(projectId: String? = null, onCreated: (Conversation) -> Unit = {}) {
        viewModelScope.launch {
            val modelId = _uiState.value.selectedModelId
            repository.createConversation(projectId = projectId, modelId = modelId).fold(
                onSuccess = { conv ->
                    _uiState.update {
                        it.copy(
                            activeConversation = conv,
                            messages = emptyList(),
                            conversations = listOf(conv) + it.conversations
                        )
                    }
                    onCreated(conv)
                },
                onFailure = { err -> _uiState.update { it.copy(error = err.message) } }
            )
        }
    }

    fun selectModel(modelId: String) {
        _uiState.update { it.copy(selectedModelId = modelId) }
        val convId = _uiState.value.activeConversation?.id ?: return
        viewModelScope.launch {
            repository.updateConversationModel(convId, modelId)
        }
    }

    fun renameConversation(id: String, title: String) {
        viewModelScope.launch {
            repository.renameConversation(id, title).onSuccess { updated ->
                _uiState.update { state ->
                    state.copy(
                        activeConversation = if (state.activeConversation?.id == id) updated else state.activeConversation,
                        conversations = state.conversations.map { if (it.id == id) updated else it }
                    )
                }
            }
        }
    }

    fun deleteConversation(id: String) {
        viewModelScope.launch {
            repository.deleteConversation(id).onSuccess {
                val remaining = _uiState.value.conversations.filterNot { it.id == id }
                _uiState.update {
                    it.copy(
                        conversations = remaining,
                        activeConversation = if (it.activeConversation?.id == id) remaining.firstOrNull() else it.activeConversation,
                        messages = if (it.activeConversation?.id == id) emptyList() else it.messages
                    )
                }
                remaining.firstOrNull()?.let { next ->
                    if (_uiState.value.activeConversation?.id == next.id) {
                        openConversation(next.id)
                    }
                }
            }
        }
    }

    fun uploadAttachment(fileName: String, mimeType: String, base64Data: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(uploading = true, error = null) }
            repository.uploadFile(
                fileName = fileName,
                mimeType = mimeType,
                base64Data = base64Data,
                folder = "android-chat",
                projectId = _uiState.value.activeConversation?.projectId
            ).fold(
                onSuccess = { asset ->
                    _uiState.update {
                        it.copy(uploading = false, attachments = it.attachments + asset)
                    }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(uploading = false, error = err.message) }
                }
            )
        }
    }

    fun removeAttachment(id: String) {
        _uiState.update {
            it.copy(attachments = it.attachments.filterNot { f -> f.id == id })
        }
    }

    fun attachAssets(assets: List<MediaAsset>) {
        if (assets.isEmpty()) return
        _uiState.update { state ->
            val existingIds = state.attachments.map { it.id }.toSet()
            val fresh = assets.filterNot { it.id in existingIds }
            state.copy(attachments = state.attachments + fresh)
        }
    }

    fun sendMessage(text: String) {
        if (text.isBlank() && _uiState.value.attachments.isEmpty()) return
        if (_uiState.value.streaming) return

        viewModelScope.launch {
            val active = _uiState.value.activeConversation ?: run {
                val created = repository.createConversation(modelId = _uiState.value.selectedModelId)
                created.getOrNull() ?: run {
                    _uiState.update { it.copy(error = created.exceptionOrNull()?.message) }
                    return@launch
                }
            }

            val prompt = text.ifBlank { "Analyze the attached file." }
            val attIds = _uiState.value.attachments.map { it.id }

            val optimisticUser = ChatMessage(
                id = "local-${System.currentTimeMillis()}",
                conversationId = active.id,
                userId = active.userId,
                role = "user",
                content = prompt,
                attachments = _uiState.value.attachments.map {
                    ChatAttachment(it.id, it.fileName, it.mimeType, it.sizeBytes, it.id)
                },
                createdAt = ""
            )

            _uiState.update {
                it.copy(
                    activeConversation = active,
                    messages = it.messages + optimisticUser,
                    attachments = emptyList(),
                    streaming = true,
                    streamBuffer = "",
                    error = null
                )
            }

            startStreaming(
                StreamChatPayload(
                    conversationId = active.id,
                    message = prompt,
                    modelId = _uiState.value.selectedModelId,
                    attachmentIds = attIds
                )
            )
        }
    }

    fun regenerateLast(assistantMessage: ChatMessage) {
        val active = _uiState.value.activeConversation ?: return
        if (_uiState.value.streaming) return
        val idx = _uiState.value.messages.indexOfFirst { it.id == assistantMessage.id }
        val precedingUser = _uiState.value.messages.take(idx.coerceAtLeast(0))
            .lastOrNull { it.role == "user" } ?: return

        _uiState.update {
            it.copy(
                messages = it.messages.filterNot { m -> m.id == assistantMessage.id },
                streaming = true,
                streamBuffer = "",
                error = null
            )
        }
        startStreaming(
            StreamChatPayload(
                conversationId = active.id,
                message = precedingUser.content,
                modelId = _uiState.value.selectedModelId,
                regenerateFromMessageId = assistantMessage.id
            )
        )
    }

    private fun startStreaming(payload: StreamChatPayload) {
        streamJob?.cancel()
        streamJob = viewModelScope.launch {
            repository.streamChat(payload).collect { event ->
                when (event) {
                    is ChatStreamEvent.Meta -> Unit
                    is ChatStreamEvent.Chunk -> {
                        _uiState.update { it.copy(streamBuffer = it.streamBuffer + event.text) }
                    }
                    is ChatStreamEvent.Done -> {
                        _uiState.update {
                            it.copy(
                                streaming = false,
                                streamBuffer = "",
                                messages = it.messages + event.message
                            )
                        }
                        repository.getConversations().onSuccess { convs ->
                            _uiState.update { it.copy(conversations = convs) }
                        }
                    }
                    is ChatStreamEvent.Error -> {
                        _uiState.update {
                            it.copy(streaming = false, streamBuffer = "", error = event.message)
                        }
                    }
                }
            }
        }
    }

    fun stopStreaming() {
        streamJob?.cancel()
        streamJob = null
        _uiState.update { it.copy(streaming = false) }
        _uiState.value.activeConversation?.id?.let { openConversation(it) }
    }
}

// ─── Agents ViewModel ─────────────────────────────────────────────────────────

data class AgentsUiState(
    val loading: Boolean = false,
    val running: Boolean = false,
    val agents: List<AgentConfig> = emptyList(),
    val runs: List<AgentRun> = emptyList(),
    val tools: List<ToolDescriptor> = emptyList(),
    val error: String? = null
)

class AgentsViewModel(private val repository: RahbarRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(AgentsUiState())
    val uiState: StateFlow<AgentsUiState> = _uiState.asStateFlow()

    fun refresh() {
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, error = null) }
            repository.getAgentsOverview().fold(
                onSuccess = { res ->
                    _uiState.update {
                        it.copy(loading = false, agents = res.agents, runs = res.runs, tools = res.tools)
                    }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(loading = false, error = err.message) }
                }
            )
        }
    }

    fun orchestrate(instruction: String, agentSlug: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(running = true, error = null) }
            repository.orchestrate(instruction, agentSlug = agentSlug).fold(
                onSuccess = {
                    _uiState.update { it.copy(running = false) }
                    refresh()
                },
                onFailure = { err ->
                    _uiState.update { it.copy(running = false, error = err.message) }
                }
            )
        }
    }

    fun toggleAgent(agent: AgentConfig) {
        viewModelScope.launch {
            repository.updateAgent(agent.id, UpdateAgentRequest(isEnabled = !agent.isEnabled))
            refresh()
        }
    }

    fun updateInstructions(agentId: String, instructions: String, preferredModel: String) {
        viewModelScope.launch {
            repository.updateAgent(
                agentId,
                UpdateAgentRequest(systemInstructions = instructions, preferredModel = preferredModel)
            )
            refresh()
        }
    }
}

// ─── Automation & Tasks ViewModel ─────────────────────────────────────────────

data class AutomationUiState(
    val loading: Boolean = false,
    val tasks: List<TaskItem> = emptyList(),
    val scheduledTasks: List<ScheduledTask> = emptyList(),
    val approvals: List<TaskApproval> = emptyList(),
    val error: String? = null
)

class AutomationViewModel(private val repository: RahbarRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(AutomationUiState())
    val uiState: StateFlow<AutomationUiState> = _uiState.asStateFlow()

    fun refresh() {
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, error = null) }
            repository.getTasksOverview().fold(
                onSuccess = { res ->
                    _uiState.update {
                        it.copy(
                            loading = false,
                            tasks = res.tasks,
                            scheduledTasks = res.scheduledTasks,
                            approvals = res.approvals
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(loading = false, error = err.message) }
                }
            )
        }
    }

    fun createTask(title: String, instruction: String, priority: String, runNow: Boolean) {
        viewModelScope.launch {
            repository.createTask(CreateTaskRequest(title, instruction, priority = priority, runImmediately = runNow))
                .onFailure { err -> _uiState.update { it.copy(error = err.message) } }
            refresh()
        }
    }

    fun approveTask(id: String) = viewModelScope.launch { repository.approveTask(id); refresh() }
    fun rejectTask(id: String) = viewModelScope.launch { repository.rejectTask(id); refresh() }
    fun cancelTask(id: String) = viewModelScope.launch { repository.cancelTask(id); refresh() }
    fun retryTask(id: String) = viewModelScope.launch { repository.retryTask(id); refresh() }

    fun createSchedule(title: String, instruction: String, scheduleType: String, timezone: String, priority: String) {
        viewModelScope.launch {
            repository.createScheduledTask(
                CreateScheduledTaskRequest(title, instruction, scheduleType, timezone = timezone, priority = priority)
            ).onFailure { err -> _uiState.update { it.copy(error = err.message) } }
            refresh()
        }
    }

    fun toggleSchedule(id: String) = viewModelScope.launch { repository.toggleScheduledTask(id); refresh() }
    fun deleteSchedule(id: String) = viewModelScope.launch { repository.deleteScheduledTask(id); refresh() }
}

// ─── Workspace Modules ViewModel (Research, Creative, Social, Projects, Notifs, Settings) ─

data class WorkspaceModulesUiState(
    val loading: Boolean = false,
    val working: Boolean = false,
    val projects: List<Project> = emptyList(),
    val researchSessions: List<ResearchSession> = emptyList(),
    val creativeJobs: List<CreativeJob> = emptyList(),
    val socialDrafts: List<SocialDraft> = emptyList(),
    val connectedAccounts: List<ConnectedAccount> = emptyList(),
    val notifications: List<NotificationItem> = emptyList(),
    val memories: List<MemoryItem> = emptyList(),
    val files: List<MediaAsset> = emptyList(),
    val error: String? = null,
    val infoMessage: String? = null
)

class WorkspaceModulesViewModel(private val repository: RahbarRepository) : ViewModel() {
    private val _uiState = MutableStateFlow(WorkspaceModulesUiState())
    val uiState: StateFlow<WorkspaceModulesUiState> = _uiState.asStateFlow()

    fun refreshAll() {
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, error = null) }
            val projects = repository.getProjects().getOrNull().orEmpty()
            val research = repository.getResearchSessions().getOrNull().orEmpty()
            val creative = repository.getCreativeJobs().getOrNull().orEmpty()
            val social = repository.getSocialDrafts().getOrNull().orEmpty()
            val apps = repository.getConnectedApps().getOrNull().orEmpty()
            val notifs = repository.getNotifications().getOrNull().orEmpty()
            val memories = repository.getMemories().getOrNull().orEmpty()
            val files = repository.getFiles().getOrNull().orEmpty()
            _uiState.update {
                it.copy(
                    loading = false,
                    projects = projects,
                    researchSessions = research,
                    creativeJobs = creative,
                    socialDrafts = social,
                    connectedAccounts = apps,
                    notifications = notifs,
                    memories = memories,
                    files = files
                )
            }
        }
    }

    fun clearBanner() = _uiState.update { it.copy(error = null, infoMessage = null) }

    fun runResearch(query: String, mode: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(working = true, error = null) }
            repository.runResearch(query, mode).fold(
                onSuccess = { session ->
                    _uiState.update {
                        it.copy(working = false, researchSessions = listOf(session) + it.researchSessions)
                    }
                },
                onFailure = { err -> _uiState.update { it.copy(working = false, error = err.message) } }
            )
        }
    }

    fun saveResearchNotes(sessionId: String, notes: String) {
        viewModelScope.launch {
            repository.updateResearchNotes(sessionId, notes).onSuccess { updated ->
                _uiState.update { state ->
                    state.copy(
                        researchSessions = state.researchSessions.map { if (it.id == sessionId) updated else it },
                        infoMessage = "Research notes saved."
                    )
                }
            }
        }
    }

    fun createCreativeJob(modality: String, subType: String, prompt: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(working = true, error = null) }
            repository.createCreativeJob(modality, subType, prompt).fold(
                onSuccess = { job ->
                    _uiState.update {
                        it.copy(working = false, creativeJobs = listOf(job) + it.creativeJobs)
                    }
                },
                onFailure = { err -> _uiState.update { it.copy(working = false, error = err.message) } }
            )
        }
    }

    fun generateSocialDraft(platform: String, topic: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(working = true, error = null) }
            repository.generateSocialDraft(platform, topic).fold(
                onSuccess = { draft ->
                    _uiState.update {
                        it.copy(working = false, socialDrafts = listOf(draft) + it.socialDrafts)
                    }
                },
                onFailure = { err -> _uiState.update { it.copy(working = false, error = err.message) } }
            )
        }
    }

    fun publishSocialDraft(id: String) {
        viewModelScope.launch {
            repository.publishSocialDraft(id).fold(
                onSuccess = { refreshAll() },
                onFailure = { err ->
                    _uiState.update { it.copy(error = err.message) }
                    refreshAll()
                }
            )
        }
    }

    fun createProject(name: String, description: String, systemContext: String) {
        viewModelScope.launch {
            repository.createProject(name, description, systemContext).onSuccess { project ->
                _uiState.update { it.copy(projects = listOf(project) + it.projects) }
            }
        }
    }

    fun deleteProject(id: String) {
        viewModelScope.launch {
            repository.deleteProject(id).onSuccess {
                _uiState.update { it.copy(projects = it.projects.filterNot { p -> p.id == id }) }
            }
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            repository.markAllNotificationsRead().onSuccess {
                _uiState.update { state ->
                    state.copy(notifications = state.notifications.map { it.copy(isRead = true) })
                }
            }
        }
    }

    fun addMemory(category: String, content: String) {
        viewModelScope.launch {
            repository.addMemory(category, content).onSuccess { mem ->
                _uiState.update { it.copy(memories = listOf(mem) + it.memories) }
            }
        }
    }

    fun deleteMemory(id: String) {
        viewModelScope.launch {
            repository.deleteMemory(id).onSuccess {
                _uiState.update { it.copy(memories = it.memories.filterNot { m -> m.id == id }) }
            }
        }
    }

    fun updateProfileAndPreferences(
        fullName: String,
        timezone: String,
        language: String,
        defaultModel: String,
        requireApproval: Boolean,
        memoryEnabled: Boolean,
        notificationsEnabled: Boolean,
        onSynced: () -> Unit = {}
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(working = true, error = null, infoMessage = null) }
            val profRes = repository.updateProfile(ProfileUpdateRequest(fullName, timezone, language))
            val prefRes = repository.updatePreferences(
                PreferencesUpdateRequest(
                    defaultModel = defaultModel,
                    requireApprovalForExternal = requireApproval,
                    memoryEnabled = memoryEnabled,
                    notificationsEnabled = notificationsEnabled
                )
            )
            val err = profRes.exceptionOrNull() ?: prefRes.exceptionOrNull()
            if (err != null) {
                _uiState.update { it.copy(working = false, error = err.message) }
            } else {
                _uiState.update { it.copy(working = false, infoMessage = "Settings synchronized with server.") }
                onSynced()
            }
        }
    }
}
