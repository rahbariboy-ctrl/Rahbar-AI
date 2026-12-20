package com.rahbar.ai.ui.screens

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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.rahbar.ai.data.model.AgentConfig
import com.rahbar.ai.ui.components.EmptyStateCard
import com.rahbar.ai.ui.components.ErrorBanner
import com.rahbar.ai.ui.components.RahbarCard
import com.rahbar.ai.ui.components.StatusLabel
import com.rahbar.ai.ui.theme.RahbarColors
import com.rahbar.ai.ui.viewmodel.AgentsUiState
import com.rahbar.ai.ui.viewmodel.AutomationUiState

@Composable
fun AgentsScreen(
    state: AgentsUiState,
    onRefresh: () -> Unit,
    onOrchestrate: (instruction: String, agentSlug: String?) -> Unit,
    onToggleAgent: (AgentConfig) -> Unit,
    onUpdateInstructions: (agentId: String, instructions: String, model: String) -> Unit
) {
    var command by remember { mutableStateOf("") }
    var selectedDelegateSlug by remember { mutableStateOf<String?>(null) }
    var editingAgent by remember { mutableStateOf<AgentConfig?>(null) }
    var instructionsDraft by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { onRefresh() }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            RahbarCard {
                Text("Master AI Agent Orchestrator", style = MaterialTheme.typography.titleLarge)
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Plans complex commands, routes specialized agents, enforces allowlisted tools, and verifies outcomes.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RahbarColors.TextSecondary
                )
                Spacer(modifier = Modifier.height(12.dp))

                OutlinedTextField(
                    value = command,
                    onValueChange = { command = it },
                    placeholder = { Text("Enter agentic command...") },
                    minLines = 2,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(10.dp))

                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    item {
                        FilterChip(
                            selected = selectedDelegateSlug == null,
                            onClick = { selectedDelegateSlug = null },
                            label = { Text("Auto-Route") }
                        )
                    }
                    items(state.agents, key = { it.id }) { ag ->
                        FilterChip(
                            selected = selectedDelegateSlug == ag.slug,
                            onClick = { selectedDelegateSlug = ag.slug },
                            label = { Text(ag.name) }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
                Button(
                    onClick = {
                        if (command.isNotBlank()) {
                            onOrchestrate(command.trim(), selectedDelegateSlug)
                            command = ""
                        }
                    },
                    enabled = !state.running && command.isNotBlank(),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(if (state.running) "Planning & Executing..." else "Execute Command")
                }

                if (state.error != null) {
                    Spacer(modifier = Modifier.height(10.dp))
                    ErrorBanner(message = state.error)
                }
            }
        }

        item {
            Text(
                text = "Specialized Agents (${state.agents.size})",
                style = MaterialTheme.typography.titleMedium
            )
        }

        items(state.agents, key = { it.id }) { agent ->
            RahbarCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(agent.name, style = MaterialTheme.typography.titleMedium)
                        Text(agent.specialty, style = MaterialTheme.typography.bodySmall, color = RahbarColors.BlueSoft)
                    }
                    Switch(
                        checked = agent.isEnabled,
                        onCheckedChange = { onToggleAgent(agent) }
                    )
                }
                Spacer(modifier = Modifier.height(8.dp))
                Text(agent.description, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${agent.preferredModel} · ${agent.allowedTools.size} tools",
                        style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                        color = RahbarColors.TextMuted
                    )
                    TextButton(
                        onClick = {
                            editingAgent = agent
                            instructionsDraft = agent.systemInstructions
                        }
                    ) {
                        Text("Edit Instructions")
                    }
                }
            }
        }

        item {
            Text(
                text = "Recent Agent Runs (${state.runs.size})",
                style = MaterialTheme.typography.titleMedium
            )
        }

        if (state.runs.isEmpty()) {
            item {
                EmptyStateCard(
                    icon = Icons.Rounded.SmartToy,
                    title = "No Agent Runs Yet",
                    description = "Run a command above to inspect execution traces and verified tool calls."
                )
            }
        } else {
            items(state.runs.take(15), key = { it.id }) { run ->
                RahbarCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(run.agentName, style = MaterialTheme.typography.titleMedium)
                        StatusLabel(status = run.status)
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(run.inputPrompt, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextPrimary)
                    if (!run.outputSummary.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = run.outputSummary,
                            style = MaterialTheme.typography.bodySmall,
                            color = RahbarColors.TextSecondary,
                            maxLines = 4,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "${run.modelUsed} · ${run.tokensUsed} tokens · ${run.durationMs}ms",
                        style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                        color = RahbarColors.TextMuted
                    )
                }
            }
        }
    }

    if (editingAgent != null) {
        val current = editingAgent!!
        AlertDialog(
            onDismissRequest = { editingAgent = null },
            title = { Text("${current.name} Instructions") },
            text = {
                OutlinedTextField(
                    value = instructionsDraft,
                    onValueChange = { instructionsDraft = it },
                    minLines = 4,
                    maxLines = 8,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onUpdateInstructions(current.id, instructionsDraft, current.preferredModel)
                        editingAgent = null
                    }
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { editingAgent = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
fun AutomationScreen(
    state: AutomationUiState,
    onRefresh: () -> Unit,
    onCreateTask: (title: String, instruction: String, priority: String, runNow: Boolean) -> Unit,
    onApproveTask: (String) -> Unit,
    onRejectTask: (String) -> Unit,
    onCancelTask: (String) -> Unit,
    onRetryTask: (String) -> Unit,
    onCreateSchedule: (title: String, instruction: String, scheduleType: String, timezone: String, priority: String) -> Unit,
    onToggleSchedule: (String) -> Unit,
    onDeleteSchedule: (String) -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var statusFilter by remember { mutableStateOf("all") }

    var schedTitle by remember { mutableStateOf("") }
    var schedInstruction by remember { mutableStateOf("") }
    var schedType by remember { mutableStateOf("daily") }

    var taskTitle by remember { mutableStateOf("") }
    var taskInstruction by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { onRefresh() }

    val pendingApprovals = state.approvals.filter { it.decision == "pending" }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(
            selectedTabIndex = selectedTab,
            containerColor = RahbarColors.SurfaceCard,
            contentColor = RahbarColors.TextPrimary
        ) {
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("Task Queue (${state.tasks.size})") })
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("Automation (${state.scheduledTasks.size})") })
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (state.error != null) {
                item { ErrorBanner(message = state.error, onRetry = onRefresh) }
            }

            if (pendingApprovals.isNotEmpty()) {
                item {
                    RahbarCard(borderColor = RahbarColors.WarningAmber.copy(alpha = 0.45f)) {
                        Text(
                            text = "Approval Gate (${pendingApprovals.size} pending)",
                            style = MaterialTheme.typography.titleMedium,
                            color = RahbarColors.WarningAmber
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        pendingApprovals.forEach { app ->
                            Text(app.actionType, style = MaterialTheme.typography.labelMedium, color = RahbarColors.BlueSoft)
                            Text(app.summary, style = MaterialTheme.typography.bodySmall)
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { onRejectTask(app.taskId) }) { Text("Reject") }
                                Button(onClick = { onApproveTask(app.taskId) }) { Text("Approve & Execute") }
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                        }
                    }
                }
            }

            if (selectedTab == 0) {
                // Create Task Card
                item {
                    RahbarCard {
                        Text("Create Tracked Task", style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedTextField(
                            value = taskTitle,
                            onValueChange = { taskTitle = it },
                            label = { Text("Task Title") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedTextField(
                            value = taskInstruction,
                            onValueChange = { taskInstruction = it },
                            label = { Text("Instruction") },
                            minLines = 2,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    if (taskTitle.isNotBlank() && taskInstruction.isNotBlank()) {
                                        onCreateTask(taskTitle.trim(), taskInstruction.trim(), "medium", false)
                                        taskTitle = ""
                                        taskInstruction = ""
                                    }
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text("Queue Task") }
                            Button(
                                onClick = {
                                    if (taskTitle.isNotBlank() && taskInstruction.isNotBlank()) {
                                        onCreateTask(taskTitle.trim(), taskInstruction.trim(), "medium", true)
                                        taskTitle = ""
                                        taskInstruction = ""
                                    }
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text("Run Immediately") }
                        }
                    }
                }

                item {
                    val statuses = listOf("all", "awaiting_approval", "running", "scheduled", "completed", "failed", "cancelled")
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(statuses) { st ->
                            FilterChip(
                                selected = statusFilter == st,
                                onClick = { statusFilter = st },
                                label = { Text(st.replace("_", " ")) }
                            )
                        }
                    }
                }

                val filtered = if (statusFilter == "all") state.tasks else state.tasks.filter { it.status == statusFilter }
                if (filtered.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = Icons.Rounded.Checklist,
                            title = "No Tasks Found",
                            description = "Create a task above or issue a command to the Master AI Agent."
                        )
                    }
                } else {
                    items(filtered, key = { it.id }) { task ->
                        RahbarCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(task.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                                StatusLabel(status = task.status)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Priority: ${task.priority} · Intent: ${task.intent}",
                                style = MaterialTheme.typography.bodySmall,
                                color = RahbarColors.TextMuted
                            )
                            if (!task.resultSummary.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(task.resultSummary, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                            }
                            if (!task.verificationNotes.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "Verified: ${task.verificationNotes}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = RahbarColors.TextMuted
                                )
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (task.status == "awaiting_approval") {
                                    Button(onClick = { onApproveTask(task.id) }) { Text("Approve") }
                                }
                                if (task.status in listOf("created", "planning", "scheduled", "awaiting_approval")) {
                                    OutlinedButton(onClick = { onCancelTask(task.id) }) { Text("Cancel") }
                                }
                                if (task.status in listOf("failed", "cancelled")) {
                                    OutlinedButton(onClick = { onRetryTask(task.id) }) { Text("Retry") }
                                }
                            }
                        }
                    }
                }
            } else {
                // Automation Schedule Creator
                item {
                    RahbarCard {
                        Text("Schedule Server Automation", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "Runs server-side on schedule even when your Android phone is offline.",
                            style = MaterialTheme.typography.bodySmall,
                            color = RahbarColors.TextSecondary
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = schedTitle,
                            onValueChange = { schedTitle = it },
                            label = { Text("Routine Title") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedTextField(
                            value = schedInstruction,
                            onValueChange = { schedInstruction = it },
                            label = { Text("Agent Instruction") },
                            minLines = 2,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(listOf("once", "daily", "weekly", "monthly")) { t ->
                                FilterChip(
                                    selected = schedType == t,
                                    onClick = { schedType = t },
                                    label = { Text(t.replaceFirstChar { it.uppercase() }) }
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Button(
                            onClick = {
                                if (schedTitle.isNotBlank() && schedInstruction.isNotBlank()) {
                                    onCreateSchedule(schedTitle.trim(), schedInstruction.trim(), schedType, "UTC", "medium")
                                    schedTitle = ""
                                    schedInstruction = ""
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Create Scheduled Routine") }
                    }
                }

                if (state.scheduledTasks.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = Icons.Rounded.Schedule,
                            title = "No Scheduled Routines",
                            description = "Create a recurring automation routine above."
                        )
                    }
                } else {
                    items(state.scheduledTasks, key = { it.id }) { job ->
                        RahbarCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(job.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                                StatusLabel(status = if (job.isPaused) "paused" else "scheduled")
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(job.instruction, style = MaterialTheme.typography.bodySmall, color = RahbarColors.TextSecondary)
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = "${job.scheduleType} · ${job.timezone} · Runs: ${job.runCount}",
                                style = MaterialTheme.typography.labelMedium,
                                color = RahbarColors.TextMuted
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { onToggleSchedule(job.id) }) {
                                    Text(if (job.isPaused) "Resume" else "Pause")
                                }
                                TextButton(onClick = { onDeleteSchedule(job.id) }) {
                                    Text("Delete", color = RahbarColors.ErrorRose)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
