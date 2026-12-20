package com.rahbar.ai.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.rahbar.ai.ui.theme.RahbarColors

@Composable
fun RahbarCard(
    modifier: Modifier = Modifier,
    borderColor: Color = RahbarColors.BorderSubtle,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        modifier = modifier,
        color = RahbarColors.SurfaceCard,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, borderColor)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            content = content
        )
    }
}

@Composable
fun StatusLabel(status: String, modifier: Modifier = Modifier) {
    val (label, color, icon) = when (status.lowercase()) {
        "connected", "completed", "approved", "success" ->
            Triple(status.replaceFirstChar { it.uppercase() }, RahbarColors.SuccessGreen, Icons.Rounded.CheckCircle)
        "running", "planning", "verifying" ->
            Triple(status.replaceFirstChar { it.uppercase() }, RahbarColors.BlueSoft, Icons.Rounded.Sync)
        "awaiting_approval" ->
            Triple("Awaiting Approval", RahbarColors.WarningAmber, Icons.Rounded.Shield)
        "configuration_required" ->
            Triple("Configuration Required", RahbarColors.WarningAmber, Icons.Rounded.Warning)
        "not_connected", "not_connected_blocked" ->
            Triple("Not Connected", RahbarColors.TextSecondary, Icons.Rounded.LinkOff)
        "paused", "cancelled" ->
            Triple(status.replaceFirstChar { it.uppercase() }, RahbarColors.TextSecondary, Icons.Rounded.PauseCircle)
        "failed", "error" ->
            Triple(status.replaceFirstChar { it.uppercase() }, RahbarColors.ErrorRose, Icons.Rounded.Error)
        else ->
            Triple(status.replace("_", " ").replaceFirstChar { it.uppercase() }, RahbarColors.TextSecondary, Icons.Rounded.Schedule)
    }

    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = color,
            modifier = Modifier.size(14.dp)
        )
        Text(
            text = label,
            color = color,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun MetricCard(
    title: String,
    value: String,
    subtitle: String,
    modifier: Modifier = Modifier
) {
    RahbarCard(modifier = modifier) {
        Text(
            text = title,
            style = MaterialTheme.typography.bodySmall,
            color = RahbarColors.TextSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = value,
            style = MaterialTheme.typography.headlineMedium.copy(fontFamily = FontFamily.Monospace),
            color = RahbarColors.TextPrimary
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = subtitle,
            style = MaterialTheme.typography.bodySmall,
            color = RahbarColors.TextMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun ErrorBanner(
    message: String,
    onRetry: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        color = Color(0xFF28121B),
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, RahbarColors.ErrorRose.copy(alpha = 0.4f))
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.ErrorOutline,
                    contentDescription = null,
                    tint = RahbarColors.ErrorRose,
                    modifier = Modifier.size(18.dp)
                )
                Text(
                    text = message,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFFECDD3)
                )
            }
            if (onRetry != null) {
                TextButton(onClick = onRetry) {
                    Text("Retry", color = RahbarColors.BlueSoft)
                }
            }
        }
    }
}

@Composable
fun OfflineBanner(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .background(Color(0xFF2D1E0A))
            .padding(horizontal = 16.dp, vertical = 8.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = Icons.Rounded.CloudOff,
                contentDescription = "Offline",
                tint = RahbarColors.WarningAmber,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = "Offline mode — cached data shown. Reconnect to sync with RAHBAR AI.",
                style = MaterialTheme.typography.bodySmall,
                color = RahbarColors.WarningAmber
            )
        }
    }
}

@Composable
fun EmptyStateCard(
    icon: ImageVector,
    title: String,
    description: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    RahbarCard(modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = RahbarColors.TextMuted,
                modifier = Modifier.size(32.dp)
            )
            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = RahbarColors.TextPrimary
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = description,
                style = MaterialTheme.typography.bodySmall,
                color = RahbarColors.TextSecondary
            )
            if (actionLabel != null && onAction != null) {
                Spacer(modifier = Modifier.height(14.dp))
                Button(onClick = onAction) {
                    Text(actionLabel)
                }
            }
        }
    }
}
