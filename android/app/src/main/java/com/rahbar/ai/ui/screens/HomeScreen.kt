package com.rahbar.ai.ui.screens

import android.app.Activity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.rahbar.ai.core.util.AndroidHelpers
import com.rahbar.ai.data.model.UserProfile
import com.rahbar.ai.ui.components.*
import com.rahbar.ai.ui.theme.RahbarColors
import com.rahbar.ai.ui.viewmodel.HomeUiState

@Composable
fun HomeScreen(
    profile: UserProfile?,
    state: HomeUiState,
    isWideScreen: Boolean,
    onRefresh: () -> Unit,
    onAttachFile: (fileName: String, mimeType: String, base64Data: String) -> Unit,
    onRemoveAttachment: (String) -> Unit,
    onExecuteMasterCommand: (String) -> Unit,
    onOpenChatWithPrompt: (String) -> Unit,
    onOpenConversation: (String) -> Unit,
    onApproveTask: (String) -> Unit,
    onNavigateRoute: (String) -> Unit
) {
    val context = LocalContext.current
    var commandText by remember { mutableStateOf("") }

    val filePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        val encoded = AndroidHelpers.readUriAsBase64(context, uri)
        if (encoded != null) {
            onAttachFile(encoded.fileName, encoded.mimeType, encoded.base64Data)
        }
    }

    val voiceLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val spoken = result.data
                ?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                commandText = if (commandText.isBlank()) spoken else "$commandText $spoken"
            }
        }
    }

    LaunchedEffect(Unit) { onRefresh() }

    val activeCount = state.tasks.count {
        it.status in listOf("created", "planning", "running", "verifying", "awaiting_approval")
    }
    val completedCount = state.tasks.count { it.status == "completed" }
    val totalTokens = state.usage.sumOf { it.totalTokens }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Welcome + Command Box
        item {
            RahbarCard {
                Text(
                    text = "Welcome back, ${profile?.fullName ?: "Workspace Owner"} · ${profile?.timezone ?: "UTC"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = RahbarColors.TextSecondary
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Command Your Personal AI OS",
                    style = MaterialTheme.typography.headlineMedium,
                    color = RahbarColors.TextPrimary
                )

                Spacer(modifier = Modifier.height(14.dp))

                OutlinedTextField(
                    value = commandText,
                    onValueChange = { commandText = it },
                    placeholder = { Text("Ask RAHBAR AI to do anything...") },
                    minLines = 3,
                    maxLines = 6,
                    modifier = Modifier.fillMaxWidth()
                )

                if (state.attachedFiles.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(8.dp))
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(state.attachedFiles, key = { it.id }) { file ->
                            InputChip(
                                selected = true,
                                onClick = { onRemoveAttachment(file.id) },
                                label = { Text(file.fileName, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                                trailingIcon = {
                                    Icon(Icons.Rounded.Close, contentDescription = "Remove", modifier = Modifier.size(14.dp))
                                }
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedButton(
                            onClick = { filePicker.launch(arrayOf("*/*")) },
                            enabled = !state.uploadingFile,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Icon(Icons.Rounded.AttachFile, contentDescription = "Attach", modifier = Modifier.size(16.dp))
                            if (isWideScreen) {
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(if (state.uploadingFile) "Uploading" else "Attach")
                            }
                        }
                        OutlinedButton(
                            onClick = {
                                runCatching {
                                    voiceLauncher.launch(AndroidHelpers.createSpeechIntent())
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Icon(Icons.Rounded.Mic, contentDescription = "Voice Input", modifier = Modifier.size(16.dp))
                            if (isWideScreen) {
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Voice")
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                val cmd = commandText.trim()
                                commandText = ""
                                onOpenChatWithPrompt(cmd)
                            },
                            enabled = commandText.isNotBlank() || state.attachedFiles.isNotEmpty(),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                        ) {
                            Text("Chat")
                        }
                        Button(
                            onClick = {
                                if (commandText.isNotBlank()) {
                                    val cmd = commandText.trim()
                                    commandText = ""
                                    onExecuteMasterCommand(cmd)
                                }
                            },
                            enabled = !state.executingCommand && commandText.isNotBlank()
                        ) {
                            Text(if (state.executingCommand) "Running..." else "Execute")
                        }
                    }
                }

                if (state.error != null) {
                    Spacer(modifier = Modifier.height(10.dp))
                    ErrorBanner(message = state.error)
                }
            }
        }

        // Quick Navigation Shortcuts
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val shortcuts = listOf(
                    Triple("chat", "AI Chat", Icons.Rounded.Chat),
                    Triple("agents", "AI Agents", Icons.Rounded.SmartToy),
                    Triple("automation", "Automation", Icons.Rounded.Schedule),
                    Triple("research", "Research", Icons.Rounded.TravelExplore),
                    Triple("creative", "Creative", Icons.Rounded.AutoAwesome),
                    Triple("social", "Social", Icons.Rounded.Share),
                    Triple("projects", "Projects", Icons.Rounded.Folder)
                )
                items(shortcuts) { (route, label, icon) ->
                    AssistChip(
                        onClick = { onNavigateRoute(route) },
                        label = { Text(label) },
                        leadingIcon = {
                            Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp))
                        }
                    )
                }
            }
        }

        // Responsive KPI Grid (2 columns phone, 4 columns tablet/landscape)
        item {
            if (isWideScreen) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    MetricCard("Active Tasks", activeCount.toString(), "Orchestrated queue", Modifier.weight(1f))
                    MetricCard("Scheduled", state.scheduledTasks.size.toString(), "Server routines", Modifier.weight(1f))
                    MetricCard("Completed", completedCount.toString(), "Verified actions", Modifier.weight(1f))
                    MetricCard("Tokens Used", totalTokens.toString(), "${state.usage.size} API calls", Modifier.weight(1f))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        MetricCard("Active Tasks", activeCount.toString(), "Orchestrated", Modifier.weight(1f))
                        MetricCard("Scheduled", state.scheduledTasks.size.toString(), "Server jobs", Modifier.weight(1f))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        MetricCard("Completed", completedCount.toString(), "Verified", Modifier.weight(1f))
                        MetricCard("Tokens Used", totalTokens.toString(), "${state.usage.size} calls", Modifier.weight(1f))
                    }
                }
            }
        }

        // Recent Tasks
        item {
            RahbarCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Recent Tasks & Approvals", style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = { onNavigateRoute("automation") }) {
                        Text("View All")
                    }
                }
                Spacer(modifier = Modifier.height(6.dp))
                if (state.tasks.isEmpty()) {
                    Text(
                        text = "No tasks yet. Issue a command above to run the Master Agent.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RahbarColors.TextSecondary
                    )
                } else {
                    state.tasks.take(5).forEachIndexed { idx, task ->
                        if (idx > 0) HorizontalDivider(color = RahbarColors.BorderSubtle, modifier = Modifier.padding(vertical = 10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = task.title,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Medium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Spacer(modifier = Modifier.height(3.dp))
                                StatusLabel(status = task.status)
                            }
                            if (task.status == "awaiting_approval") {
                                Button(
                                    onClick = { onApproveTask(task.id) },
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                ) {
                                    Text("Approve", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Recent Conversations
        item {
            RahbarCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Recent Conversations", style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = { onNavigateRoute("chat") }) {
                        Text("Open Chat")
                    }
                }
                Spacer(modifier = Modifier.height(6.dp))
                if (state.conversations.isEmpty()) {
                    Text(
                        text = "No conversations synchronized yet.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RahbarColors.TextSecondary
                    )
                } else {
                    state.conversations.take(5).forEachIndexed { idx, conv ->
                        if (idx > 0) HorizontalDivider(color = RahbarColors.BorderSubtle, modifier = Modifier.padding(vertical = 10.dp))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onOpenConversation(conv.id) },
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = conv.title,
                                    style = MaterialTheme.typography.bodyMedium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = conv.modelId,
                                    style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                                    color = RahbarColors.TextMuted
                                )
                            }
                            Icon(
                                imageVector = Icons.Rounded.ChevronRight,
                                contentDescription = "Open conversation",
                                tint = RahbarColors.TextMuted
                            )
                        }
                    }
                }
            }
        }
    }
}
