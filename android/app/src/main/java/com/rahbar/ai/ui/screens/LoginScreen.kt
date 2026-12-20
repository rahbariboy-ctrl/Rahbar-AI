package com.rahbar.ai.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.rahbar.ai.ui.components.ErrorBanner
import com.rahbar.ai.ui.components.RahbarCard
import com.rahbar.ai.ui.theme.RahbarColors
import com.rahbar.ai.ui.viewmodel.AuthUiState

@Composable
fun LoginScreen(
    state: AuthUiState,
    defaultEmail: String,
    defaultBackendUrl: String,
    onSignIn: (email: String, fullName: String, backendUrl: String) -> Unit
) {
    var email by remember { mutableStateOf(defaultEmail) }
    var fullName by remember { mutableStateOf("Rahbar Islam") }
    var backendUrl by remember { mutableStateOf(defaultBackendUrl) }
    var showServerField by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        RahbarCard(
            modifier = Modifier
                .widthIn(max = 460.dp)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
        ) {
            Text(
                text = "Personal AI Operating System",
                style = MaterialTheme.typography.bodySmall,
                color = RahbarColors.BlueSoft,
                fontWeight = FontWeight.Medium
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "RAHBAR AI",
                style = MaterialTheme.typography.headlineMedium,
                color = RahbarColors.TextPrimary
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "One Agent. Multiple Intelligence. One Workspace. Complete Control.",
                style = MaterialTheme.typography.bodySmall,
                color = RahbarColors.TextSecondary
            )

            Spacer(modifier = Modifier.height(22.dp))

            OutlinedTextField(
                value = fullName,
                onValueChange = { fullName = it },
                label = { Text("Workspace Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Spacer(modifier = Modifier.height(12.dp))

            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Account Email") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                modifier = Modifier.fillMaxWidth()
            )

            Spacer(modifier = Modifier.height(8.dp))

            TextButton(
                onClick = { showServerField = !showServerField },
                contentPadding = PaddingValues(0.dp)
            ) {
                Text(
                    text = if (showServerField) "Hide Backend Server URL" else "Configure Backend Server URL",
                    style = MaterialTheme.typography.bodySmall,
                    color = RahbarColors.TextSecondary
                )
            }

            if (showServerField) {
                OutlinedTextField(
                    value = backendUrl,
                    onValueChange = { backendUrl = it },
                    label = { Text("RAHBAR AI Server URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(12.dp))
            }

            if (state.error != null) {
                Spacer(modifier = Modifier.height(8.dp))
                ErrorBanner(message = state.error)
            }

            Spacer(modifier = Modifier.height(18.dp))

            Button(
                onClick = { onSignIn(email, fullName, backendUrl) },
                enabled = !state.isLoading && email.contains("@"),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
            ) {
                if (state.isLoading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.onPrimary
                    )
                } else {
                    Icon(
                        imageVector = Icons.Rounded.Lock,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Sign In to Workspace")
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
            HorizontalDivider(color = RahbarColors.BorderSubtle)
            Spacer(modifier = Modifier.height(12.dp))

            Row(
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.Shield,
                    contentDescription = null,
                    tint = RahbarColors.BlueSoft,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = "Session tokens are encrypted in Android Keystore. All AI keys and privileged operations stay on the RAHBAR AI server.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RahbarColors.TextMuted
                )
            }
        }
    }
}
