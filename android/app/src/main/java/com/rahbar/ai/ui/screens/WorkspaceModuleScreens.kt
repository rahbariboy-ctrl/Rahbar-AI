package com.rahbar.ai.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.rahbar.ai.data.model.SystemCapabilities
import com.rahbar.ai.data.model.UserPreferences
import com.rahbar.ai.data.model.UserProfile
import com.rahbar.ai.ui.components.EmptyStateCard
import com.rahbar.ai.ui.components.ErrorBanner
import com.rahbar.ai.ui.components.RahbarCard
import com.rahbar.ai.ui.components.StatusLabel
import com.rahbar.ai.ui.theme.RahbarColors
import com.rahbar.ai.ui.viewmodel.WorkspaceModulesUiState

// ─── 1. Research Workspace ────────────────────────────────────────────────────

@Composable
fun ResearchScreen(
    state: WorkspaceModulesUiState,
    onRefresh: () -> Unit,
    onRunResearch: (query: String, mode: String) -> Unit,
    onSaveNotes: (sessionId: String, notes: String) -> Unit
) {
    val context = LocalContext.current
    var query by remember { mutableStateOf("") }
    var mode by remember { mutableStateOf("web") }
    var selectedSessionId by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) { onRefresh() }

    val activeSession = state.researchSessions.firstOrNull { it.id == selectedSessionId }
        ?: state.researchSessions.firstOrNull()

    var notesDraft by remember(activeSession?.id) {
        mutableStateOf(activeSession?.notes ?: "")
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            RahbarCard {
                Text("Research Workspace", style = MaterialTheme.typography.titleLarge)
                Text(
                    text = "Grounded search separates verified external sources from AI synthesis.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RahbarColors.TextSecondary
                )
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Ask a research question...") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("web", "deep", "academic", "document")) { m ->
                        FilterChip(
                            selected = mode == m,
                            onClick = { mode = m },
                            label = { Text(m.replaceFirstChar { it.uppercase() }) }
                        )
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                Button(
                    onClick = {
                        if (query.isNotBlank()) {
                            onRunResearch(query.trim(), mode)
                            query = ""
                        }
                    },
                    enabled = !state.working && query.isNotBlank(),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (state.working) "Searching Sources..." else "Run Grounded Research")
                }
                if (state.error != null) {
                    Spacer(modifier = Modifier.height(8.dp))
                    ErrorBanner(message = state.error)
                }
            }
        }

        if (state.researchSessions.isNotEmpty()) {
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(state.researchSessions, key = { it.id }) { sess ->
                        FilterChip(
                            selected = activeSession?.id == sess.id,
                            onClick = { selectedSessionId = sess.id },
                            label = { Text(sess.query.take(28)) }
                        )
                    }
                }
            }
        }

        if (activeSession == null) {
            item {
                EmptyStateCard(
                    icon = Icons.Rounded.TravelExplore,
                    title = "No Research Sessions",
                    description = "Run a grounded query above to view verified sources and synthesis."
                )
            }
        } else {
            item {
                RahbarCard {
                    Text(
                        text = "${activeSession.mode.uppercase()} · ${activeSession.modelUsed}",
                        style = MaterialTheme.typography.labelMedium,
                        color = RahbarColors.BlueSoft
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(activeSession.query, style = MaterialTheme.typography.titleMedium)
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(activeSession.analysisMarkdown, style = MaterialTheme.typography.bodyMedium)
                }
            }

            item {
                RahbarCard {
                    Text(
                        text = "Verified Sources (${activeSession.sources.size})",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    if (activeSession.sources.isEmpty()) {
                        Text(
                            text = "No external web grounding sources were returned.",
                            style = MaterialTheme.typography.bodySmall,
                            color = RahbarColors.TextSecondary
                        )
                    } else {
                        activeSession.sources.forEachIndexed { idx, src ->
                            if (idx > 0) HorizontalDivider(color = RahbarColors.BorderSubtle, modifier = Modifier.padding(vertical = 8.dp))
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        runCatching {
                                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(src.uri)))
                                        }
                                    }
                            ) {
                                Text("[${idx + 1}] ${src.title}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                                Text(src.uri, style = MaterialTheme.typography.labelMedium, color = RahbarColors.BlueSoft)
                            }
                        }
                    }
                }
            }

            item {
                RahbarCard {
                    Text("Research Notes", style = MaterialTheme.typography.titleMedium)
                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedTextField(
                        value = notesDraft,
                        onValueChange = { notesDraft = it },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedButton(onClick = { onSaveNotes(activeSession.id, notesDraft) }) {
                        Text("Save Notes")
                    }
                }
            }
        }
    }
}

// ─── 2. Creative Studio ───────────────────────────────────────────────────────

@Composable
fun CreativeStudioScreen(
    state: WorkspaceModulesUiState,
    onRefresh: () -> Unit,
    onCreateJob: (modality: String, subType: String, prompt: String) -> Unit
) {
    val subTypesMap = mapOf(
        "image" to listOf("Image Generation", "Poster Design", "Thumbnail Design", "Background Removal"),
        "video" to listOf("Text to Video", "Script to Video", "Shorts Generation", "Reels Generation"),
        "audio" to listOf("Text to Speech", "Audio Transcription", "Voiceover")
    )

    var modality by remember { mutableStateOf("image") }
    var subType by remember { mutableStateOf(subTypesMap["image"]!!.first()) }
    var prompt by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { onRefresh() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            RahbarCard {
                Text("Creative Studio", style = MaterialTheme.typography.titleLarge)
                Text(
                    text = "Drafts AI production specifications for Image, Video, and Audio. Direct media synthesis displays Configuration Required until enabled.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RahbarColors.TextSecondary
                )
                Spacer(modifier = Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("image", "video", "audio").forEach { m ->
                        FilterChip(
                            selected = modality == m,
                            onClick = {
                                modality = m
                                subType = subTypesMap[m]!!.first()
                            },
                            label = { Text(m.replaceFirstChar { it.uppercase() }) }
                        )
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(subTypesMap[modality].orEmpty()) { st ->
                        FilterChip(
                            selected = subType == st,
                            onClick = { subType = st },
                            label = { Text(st) }
                        )
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                OutlinedTextField(
                    value = prompt,
                    onValueChange = { prompt = it },
                    placeholder = { Text("Describe your creative concept...") },
                    minLines = 2,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(10.dp))
                Button(
                    onClick = {
                        if (prompt.isNotBlank()) {
                            onCreateJob(modality, subType, prompt.trim())
                            prompt = ""
                        }
                    },
                    enabled = !state.working && prompt.isNotBlank(),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (state.working) "Drafting Blueprint..." else "Create Studio Blueprint")
                }
            }
        }

        if (state.creativeJobs.isEmpty()) {
            item {
                EmptyStateCard(
                    icon = Icons.Rounded.AutoAwesome,
                    title = "No Creative Jobs Yet",
                    description = "Select Image, Video, or Audio above to generate a production specification."
                )
            }
        } else {
            items(state.creativeJobs, key = { it.id }) { job ->
                RahbarCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${job.modality.uppercase()} · ${job.subType}",
                            style = MaterialTheme.typography.labelMedium,
                            color = RahbarColors.BlueSoft
                        )
                        StatusLabel(status = job.status)
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(job.prompt, style = MaterialTheme.typography.titleMedium)
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(job.generatedBrief, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                }
            }
        }
    }
}

// ─── 3. Social Media Dashboard ────────────────────────────────────────────────

@Composable
fun SocialMediaScreen(
    state: WorkspaceModulesUiState,
    onRefresh: () -> Unit,
    onGenerateDraft: (platform: String, topic: String) -> Unit,
    onPublishDraft: (String) -> Unit
) {
    val platforms = listOf("youtube", "instagram", "facebook", "whatsapp", "telegram")
    var platform by remember { mutableStateOf("instagram") }
    var topic by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { onRefresh() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(platforms) { p ->
                    val acc = state.connectedAccounts.firstOrNull { it.providerKey == p }
                    RahbarCard(modifier = Modifier.width(165.dp)) {
                        Text(p.replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(6.dp))
                        StatusLabel(status = acc?.status ?: "not_connected")
                    }
                }
            }
        }

        item {
            RahbarCard {
                Text("Social Content Generator", style = MaterialTheme.typography.titleMedium)
                Spacer(modifier = Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(platforms) { p ->
                        FilterChip(
                            selected = platform == p,
                            onClick = { platform = p },
                            label = { Text(p.replaceFirstChar { it.uppercase() }) }
                        )
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = topic,
                    onValueChange = { topic = it },
                    placeholder = { Text("Post topic or announcement...") },
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(10.dp))
                Button(
                    onClick = {
                        if (topic.isNotBlank()) {
                            onGenerateDraft(platform, topic.trim())
                            topic = ""
                        }
                    },
                    enabled = !state.working && topic.isNotBlank(),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (state.working) "Generating Draft..." else "Generate Draft")
                }
                if (state.error != null) {
                    Spacer(modifier = Modifier.height(8.dp))
                    ErrorBanner(message = state.error)
                }
            }
        }

        items(state.socialDrafts, key = { it.id }) { draft ->
            RahbarCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${draft.platform.uppercase()} · ${draft.title}",
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.weight(1f)
                    )
                    StatusLabel(status = draft.status)
                }
                Spacer(modifier = Modifier.height(6.dp))
                Text(draft.caption, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                if (draft.hashtags.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = draft.hashtags.joinToString(" ") { "#$it" },
                        style = MaterialTheme.typography.labelMedium,
                        color = RahbarColors.BlueSoft
                    )
                }
                Spacer(modifier = Modifier.height(10.dp))
                Button(onClick = { onPublishDraft(draft.id) }) {
                    Text("Approve & Publish")
                }
            }
        }
    }
}

// ─── 4. Project Management ────────────────────────────────────────────────────

@Composable
fun ProjectsScreen(
    state: WorkspaceModulesUiState,
    onRefresh: () -> Unit,
    onCreateProject: (name: String, description: String, context: String) -> Unit,
    onDeleteProject: (String) -> Unit,
    onOpenProjectChat: (String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var context by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { onRefresh() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            RahbarCard {
                Text("Create Project", style = MaterialTheme.typography.titleMedium)
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Project Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = context,
                    onValueChange = { context = it },
                    label = { Text("AI System Context") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(10.dp))
                Button(
                    onClick = {
                        if (name.isNotBlank()) {
                            onCreateProject(name.trim(), description.trim(), context.trim())
                            name = ""
                            description = ""
                            context = ""
                        }
                    },
                    enabled = name.isNotBlank(),
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Create Project") }
            }
        }

        items(state.projects, key = { it.id }) { proj ->
            RahbarCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(proj.name, style = MaterialTheme.typography.titleMedium)
                    IconButton(onClick = { onDeleteProject(proj.id) }) {
                        Icon(Icons.Rounded.DeleteOutline, contentDescription = "Delete", tint = RahbarColors.TextMuted)
                    }
                }
                if (proj.description.isNotBlank()) {
                    Text(proj.description, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                }
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedButton(onClick = { onOpenProjectChat(proj.id) }) {
                    Text("Open Project Chat")
                }
            }
        }
    }
}

// ─── 5. Notifications ─────────────────────────────────────────────────────────

@Composable
fun NotificationsScreen(
    state: WorkspaceModulesUiState,
    onRefresh: () -> Unit,
    onMarkAllRead: () -> Unit
) {
    LaunchedEffect(Unit) { onRefresh() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Notifications", style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = onMarkAllRead) { Text("Mark All Read") }
            }
        }

        if (state.notifications.isEmpty()) {
            item {
                EmptyStateCard(
                    icon = Icons.Rounded.NotificationsNone,
                    title = "No Notifications",
                    description = "Task completions, approvals, and automation alerts appear here."
                )
            }
        } else {
            items(state.notifications, key = { it.id }) { notif ->
                RahbarCard(
                    borderColor = if (notif.isRead) RahbarColors.BorderSubtle else RahbarColors.BluePrimary.copy(alpha = 0.5f)
                ) {
                    Text(notif.title, style = MaterialTheme.typography.titleMedium)
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(notif.message, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = notif.createdAt,
                        style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                        color = RahbarColors.TextMuted
                    )
                }
            }
        }
    }
}

// ─── 6. Settings, Memory & Connected Apps ─────────────────────────────────────

@Composable
fun SettingsScreen(
    profile: UserProfile?,
    preferences: UserPreferences?,
    capabilities: SystemCapabilities?,
    backendUrl: String,
    state: WorkspaceModulesUiState,
    onRefresh: () -> Unit,
    onSaveSettings: (
        fullName: String,
        timezone: String,
        language: String,
        defaultModel: String,
        requireApproval: Boolean,
        memoryEnabled: Boolean,
        notificationsEnabled: Boolean
    ) -> Unit,
    onAddMemory: (category: String, content: String) -> Unit,
    onDeleteMemory: (String) -> Unit,
    onSignOut: () -> Unit
) {
    var fullName by remember(profile) { mutableStateOf(profile?.fullName ?: "") }
    var timezone by remember(profile) { mutableStateOf(profile?.timezone ?: "UTC") }
    var language by remember(profile) { mutableStateOf(profile?.language ?: "en") }
    var defaultModel by remember(preferences) { mutableStateOf(preferences?.defaultModel ?: "gemini-4-hydrogen") }
    var requireApproval by remember(preferences) { mutableStateOf(preferences?.requireApprovalForExternal ?: true) }
    var memoryEnabled by remember(preferences) { mutableStateOf(preferences?.memoryEnabled ?: true) }
    var notificationsEnabled by remember(preferences) { mutableStateOf(preferences?.notificationsEnabled ?: true) }
    var newMemory by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { onRefresh() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            RahbarCard {
                Text("Account & Preferences", style = MaterialTheme.typography.titleMedium)
                Text(
                    text = "${profile?.email ?: ""} · Server: $backendUrl",
                    style = MaterialTheme.typography.bodySmall,
                    color = RahbarColors.TextMuted
                )
                Spacer(modifier = Modifier.height(10.dp))
                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it },
                    label = { Text("Display Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = timezone,
                        onValueChange = { timezone = it },
                        label = { Text("Timezone") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = language,
                        onValueChange = { language = it },
                        label = { Text("Language") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                Spacer(modifier = Modifier.height(10.dp))

                val availableModels = capabilities?.configuredModels.orEmpty()
                if (availableModels.isNotEmpty()) {
                    Text("Default AI Model", style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                    Spacer(modifier = Modifier.height(6.dp))
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(availableModels, key = { it.id }) { m ->
                            FilterChip(
                                selected = defaultModel == m.id,
                                onClick = { defaultModel = m.id },
                                label = { Text("${m.providerName} · ${m.label}") }
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Require Approval for External Actions", style = MaterialTheme.typography.bodySmall)
                    Switch(checked = requireApproval, onCheckedChange = { requireApproval = it })
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Persistent AI Memory", style = MaterialTheme.typography.bodySmall)
                    Switch(checked = memoryEnabled, onCheckedChange = { memoryEnabled = it })
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Notifications", style = MaterialTheme.typography.bodySmall)
                    Switch(checked = notificationsEnabled, onCheckedChange = { notificationsEnabled = it })
                }

                Spacer(modifier = Modifier.height(10.dp))
                Button(
                    onClick = {
                        onSaveSettings(
                            fullName,
                            timezone,
                            language,
                            defaultModel,
                            requireApproval,
                            memoryEnabled,
                            notificationsEnabled
                        )
                    },
                    enabled = !state.working,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (state.working) "Synchronizing..." else "Save Settings")
                }

                if (state.error != null) {
                    Spacer(modifier = Modifier.height(8.dp))
                    ErrorBanner(message = state.error)
                }
                if (state.infoMessage != null) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(state.infoMessage, style = MaterialTheme.typography.bodySmall, color = RahbarColors.SuccessGreen)
                }
            }
        }

        // Connected Integrations & AI Providers
        item {
            RahbarCard {
                Text("Connected Integrations & Providers", style = MaterialTheme.typography.titleMedium)
                Spacer(modifier = Modifier.height(8.dp))
                state.connectedAccounts.forEachIndexed { idx, acc ->
                    if (idx > 0) HorizontalDivider(color = RahbarColors.BorderSubtle, modifier = Modifier.padding(vertical = 8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(acc.providerName, style = MaterialTheme.typography.bodyMedium)
                            Text(acc.details, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextMuted)
                        }
                        StatusLabel(status = acc.status)
                    }
                }
            }
        }

        // Persistent Memory Manager
        item {
            RahbarCard {
                Text("AI Memory (${state.memories.size})", style = MaterialTheme.typography.titleMedium)
                Spacer(modifier = Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = newMemory,
                        onValueChange = { newMemory = it },
                        placeholder = { Text("Add workspace memory...") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = {
                            if (newMemory.isNotBlank()) {
                                onAddMemory("preference", newMemory.trim())
                                newMemory = ""
                            }
                        }
                    ) { Text("Add") }
                }
                Spacer(modifier = Modifier.height(8.dp))
                state.memories.forEach { mem ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "[${mem.category}] ${mem.content}",
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(onClick = { onDeleteMemory(mem.id) }) {
                            Icon(Icons.Rounded.DeleteOutline, contentDescription = "Delete memory", modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }
        }

        item {
            OutlinedButton(
                onClick = onSignOut,
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.Logout, contentDescription = null, tint = RahbarColors.ErrorRose)
                Spacer(modifier = Modifier.width(8.dp))
                Text("Sign Out", color = RahbarColors.ErrorRose)
            }
        }
    }
}
