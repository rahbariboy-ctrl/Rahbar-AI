package com.rahbar.ai.ui.screens

import android.app.Activity
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.rahbar.ai.core.util.AndroidHelpers
import com.rahbar.ai.data.model.ChatMessage
import com.rahbar.ai.ui.components.ErrorBanner
import com.rahbar.ai.ui.theme.RahbarColors
import com.rahbar.ai.ui.viewmodel.ChatUiState

@Composable
fun ChatScreen(
    state: ChatUiState,
    isWideScreen: Boolean,
    initialPrompt: String? = null,
    onConsumeInitialPrompt: () -> Unit = {},
    onSelectConversation: (String) -> Unit,
    onNewConversation: () -> Unit,
    onSearchConversations: (String) -> Unit,
    onRenameConversation: (String, String) -> Unit,
    onDeleteConversation: (String) -> Unit,
    onSelectModel: (String) -> Unit,
    onUploadAttachment: (fileName: String, mimeType: String, base64Data: String) -> Unit,
    onRemoveAttachment: (String) -> Unit,
    onSendMessage: (String) -> Unit,
    onStopStreaming: () -> Unit,
    onRegenerate: (ChatMessage) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var inputText by remember { mutableStateOf("") }
    var showConversationsSheet by remember { mutableStateOf(false) }
    var showModelMenu by remember { mutableStateOf(false) }
    var renameTargetId by remember { mutableStateOf<String?>(null) }
    var renameDraft by remember { mutableStateOf("") }
    val listState = rememberLazyListState()

    LaunchedEffect(initialPrompt) {
        if (!initialPrompt.isNullOrBlank()) {
            onSendMessage(initialPrompt)
            onConsumeInitialPrompt()
        }
    }

    LaunchedEffect(state.messages.size, state.streamBuffer) {
        if (state.messages.isNotEmpty() || state.streamBuffer.isNotEmpty()) {
            val total = state.messages.size + if (state.streaming) 1 else 0
            if (total > 0) listState.animateScrollToItem(total - 1)
        }
    }

    val filePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        uri ?: return@rememberLauncherForActivityResult
        AndroidHelpers.readUriAsBase64(context, uri)?.let { encoded ->
            onUploadAttachment(encoded.fileName, encoded.mimeType, encoded.base64Data)
        }
    }

    val voiceLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { res ->
        if (res.resultCode == Activity.RESULT_OK) {
            val spoken = res.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                inputText = if (inputText.isBlank()) spoken else "$inputText $spoken"
            }
        }
    }

    Row(modifier = Modifier.fillMaxSize()) {
        // Persistent Conversation History Sidebar on Tablets / Landscape
        if (isWideScreen) {
            Surface(
                modifier = Modifier
                    .width(270.dp)
                    .fillMaxHeight(),
                color = RahbarColors.SurfaceCard,
                border = BorderStroke(1.dp, RahbarColors.BorderSubtle)
            ) {
                ConversationHistoryPane(
                    state = state,
                    onSearch = onSearchConversations,
                    onNew = onNewConversation,
                    onSelect = onSelectConversation,
                    onRequestRename = { id, current ->
                        renameTargetId = id
                        renameDraft = current
                    },
                    onDelete = onDeleteConversation
                )
            }
        }

        // Main Streaming Chat Pane
        Column(modifier = Modifier.weight(1f).fillMaxHeight()) {
            // Top Controls: Model Selector + History Drawer Button (on phone)
            Surface(
                color = RahbarColors.SurfaceCard,
                border = BorderStroke(1.dp, RahbarColors.BorderSubtle)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (!isWideScreen) {
                            IconButton(onClick = { showConversationsSheet = true }) {
                                Icon(Icons.Rounded.History, contentDescription = "Conversations")
                            }
                        }

                        Box {
                            val activeModelLabel = state.models
                                .firstOrNull { it.id == state.selectedModelId }
                                ?.let { "${it.providerName} · ${it.label}" }
                                ?: state.selectedModelId

                            OutlinedButton(onClick = { showModelMenu = true }) {
                                Text(
                                    text = activeModelLabel,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Icon(Icons.Rounded.ArrowDropDown, contentDescription = "Select Model")
                            }

                            DropdownMenu(
                                expanded = showModelMenu,
                                onDismissRequest = { showModelMenu = false }
                            ) {
                                if (state.models.isEmpty()) {
                                    DropdownMenuItem(
                                        text = { Text("No configured models") },
                                        onClick = { showModelMenu = false }
                                    )
                                } else {
                                    state.models.forEach { model ->
                                        DropdownMenuItem(
                                            text = { Text("${model.providerName} · ${model.label}") },
                                            onClick = {
                                                onSelectModel(model.id)
                                                showModelMenu = false
                                            }
                                        )
                                    }
                                }
                            }
                        }
                    }

                    IconButton(onClick = onNewConversation) {
                        Icon(Icons.Rounded.AddComment, contentDescription = "New Conversation")
                    }
                }
            }

            // Messages List
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (state.messages.isEmpty() && !state.streaming) {
                    item {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 48.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    text = "RAHBAR AI Streaming Chat",
                                    style = MaterialTheme.typography.titleLarge
                                )
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(
                                    text = "Synchronized across Android and Web. Attach files, dictate with voice, or switch configured AI models.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = RahbarColors.TextSecondary
                                )
                            }
                        }
                    }
                }

                items(state.messages, key = { it.id }) { msg ->
                    val isUser = msg.role == "user"
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start
                    ) {
                        Surface(
                            modifier = Modifier.widthIn(max = 640.dp),
                            color = if (isUser) Color(0xFF15294D) else RahbarColors.SurfaceCard,
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(
                                1.dp,
                                if (isUser) RahbarColors.BluePrimary.copy(alpha = 0.45f)
                                else RahbarColors.BorderSubtle
                            )
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                if (msg.attachments.isNotEmpty()) {
                                    msg.attachments.forEach { att ->
                                        Text(
                                            text = "Attachment: ${att.fileName}",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = RahbarColors.BlueSoft
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                }
                                Text(
                                    text = msg.content,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = RahbarColors.TextPrimary
                                )
                                if (!isUser) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    HorizontalDivider(color = RahbarColors.BorderSubtle)
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "${msg.modelId ?: ""} · ${msg.tokensUsed} tok · ${msg.latencyMs}ms",
                                            style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                                            color = RahbarColors.TextMuted
                                        )
                                        Row {
                                            IconButton(
                                                onClick = { clipboard.setText(AnnotatedString(msg.content)) },
                                                modifier = Modifier.size(30.dp)
                                            ) {
                                                Icon(Icons.Rounded.ContentCopy, contentDescription = "Copy", modifier = Modifier.size(16.dp))
                                            }
                                            IconButton(
                                                onClick = { onRegenerate(msg) },
                                                enabled = !state.streaming,
                                                modifier = Modifier.size(30.dp)
                                            ) {
                                                Icon(Icons.Rounded.Refresh, contentDescription = "Regenerate", modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (state.streaming) {
                    item {
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            color = RahbarColors.SurfaceCard,
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, RahbarColors.BluePrimary.copy(alpha = 0.45f))
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Text(
                                    text = state.streamBuffer.ifEmpty { "Streaming response..." },
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = RahbarColors.TextPrimary
                                )
                            }
                        }
                    }
                }

                if (state.error != null) {
                    item { ErrorBanner(message = state.error) }
                }
            }

            // Attachments + Composer Bar
            Surface(
                color = RahbarColors.SurfaceCard,
                border = BorderStroke(1.dp, RahbarColors.BorderSubtle)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    if (state.attachments.isNotEmpty()) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(state.attachments, key = { it.id }) { att ->
                                InputChip(
                                    selected = true,
                                    onClick = { onRemoveAttachment(att.id) },
                                    label = { Text(att.fileName, maxLines = 1) },
                                    trailingIcon = {
                                        Icon(Icons.Rounded.Close, contentDescription = "Remove", modifier = Modifier.size(14.dp))
                                    }
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                    }

                    Row(
                        verticalAlignment = Alignment.Bottom,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        IconButton(
                            onClick = { filePicker.launch(arrayOf("*/*")) },
                            enabled = !state.uploading && !state.streaming
                        ) {
                            Icon(Icons.Rounded.AttachFile, contentDescription = "Attach File")
                        }
                        IconButton(
                            onClick = {
                                runCatching {
                                    voiceLauncher.launch(AndroidHelpers.createSpeechIntent())
                                }
                            }
                        ) {
                            Icon(Icons.Rounded.Mic, contentDescription = "Voice Input")
                        }
                        OutlinedTextField(
                            value = inputText,
                            onValueChange = { inputText = it },
                            placeholder = {
                                Text(if (state.uploading) "Uploading..." else "Message RAHBAR AI...")
                            },
                            maxLines = 4,
                            modifier = Modifier.weight(1f)
                        )
                        if (state.streaming) {
                            IconButton(onClick = onStopStreaming) {
                                Icon(Icons.Rounded.StopCircle, contentDescription = "Stop", tint = RahbarColors.ErrorRose)
                            }
                        } else {
                            IconButton(
                                onClick = {
                                    val prompt = inputText.trim()
                                    if (prompt.isNotEmpty() || state.attachments.isNotEmpty()) {
                                        inputText = ""
                                        onSendMessage(prompt)
                                    }
                                },
                                enabled = inputText.isNotBlank() || state.attachments.isNotEmpty()
                            ) {
                                Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Send", tint = RahbarColors.BluePrimary)
                            }
                        }
                    }
                }
            }
        }
    }

    // Mobile Conversation Picker Modal
    if (showConversationsSheet) {
        AlertDialog(
            onDismissRequest = { showConversationsSheet = false },
            title = { Text("Conversations") },
            text = {
                Box(modifier = Modifier.height(360.dp)) {
                    ConversationHistoryPane(
                        state = state,
                        onSearch = onSearchConversations,
                        onNew = {
                            onNewConversation()
                            showConversationsSheet = false
                        },
                        onSelect = {
                            onSelectConversation(it)
                            showConversationsSheet = false
                        },
                        onRequestRename = { id, title ->
                            renameTargetId = id
                            renameDraft = title
                        },
                        onDelete = onDeleteConversation
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = { showConversationsSheet = false }) { Text("Close") }
            }
        )
    }

    if (renameTargetId != null) {
        AlertDialog(
            onDismissRequest = { renameTargetId = null },
            title = { Text("Rename Conversation") },
            text = {
                OutlinedTextField(
                    value = renameDraft,
                    onValueChange = { renameDraft = it },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        val id = renameTargetId
                        if (id != null && renameDraft.isNotBlank()) {
                            onRenameConversation(id, renameDraft.trim())
                        }
                        renameTargetId = null
                    }
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { renameTargetId = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun ConversationHistoryPane(
    state: ChatUiState,
    onSearch: (String) -> Unit,
    onNew: () -> Unit,
    onSelect: (String) -> Unit,
    onRequestRename: (String, String) -> Unit,
    onDelete: (String) -> Unit
) {
    Column(modifier = Modifier.fillMaxSize().padding(10.dp)) {
        Button(onClick = onNew, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(modifier = Modifier.width(6.dp))
            Text("New Conversation")
        }
        Spacer(modifier = Modifier.height(8.dp))
        OutlinedTextField(
            value = state.searchQuery,
            onValueChange = onSearch,
            placeholder = { Text("Search...") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(modifier = Modifier.height(8.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(state.conversations, key = { it.id }) { conv ->
                val isSelected = state.activeConversation?.id == conv.id
                Surface(
                    color = if (isSelected) Color(0xFF15294D) else Color.Transparent,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onSelect(conv.id) }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = conv.title,
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = conv.modelId,
                                style = MaterialTheme.typography.labelMedium,
                                color = RahbarColors.TextMuted,
                                maxLines = 1
                            )
                        }
                        Row {
                            IconButton(
                                onClick = { onRequestRename(conv.id, conv.title) },
                                modifier = Modifier.size(26.dp)
                            ) {
                                Icon(Icons.Rounded.Edit, contentDescription = "Rename", modifier = Modifier.size(14.dp))
                            }
                            IconButton(
                                onClick = { onDelete(conv.id) },
                                modifier = Modifier.size(26.dp)
                            ) {
                                Icon(Icons.Rounded.DeleteOutline, contentDescription = "Delete", modifier = Modifier.size(14.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}
