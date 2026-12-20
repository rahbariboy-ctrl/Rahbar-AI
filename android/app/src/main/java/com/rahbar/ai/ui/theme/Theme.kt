package com.rahbar.ai.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object RahbarColors {
    val CanvasDark = Color(0xFF070B14)
    val SurfaceCard = Color(0xFF0B1222)
    val SurfaceElevated = Color(0xFF141E33)
    val BorderSubtle = Color(0xFF1E293B)
    val BluePrimary = Color(0xFF3B82F6)
    val BlueSoft = Color(0xFF60A5FA)
    val VioletAccent = Color(0xFF8B5CF6)
    val TextPrimary = Color(0xFFF1F5F9)
    val TextSecondary = Color(0xFF94A3B8)
    val TextMuted = Color(0xFF64748B)
    val SuccessGreen = Color(0xFF34D399)
    val WarningAmber = Color(0xFFFBBF24)
    val ErrorRose = Color(0xFFFB7185)
}

private val RahbarDarkColorScheme = darkColorScheme(
    primary = RahbarColors.BluePrimary,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF1D3B73),
    onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = RahbarColors.VioletAccent,
    onSecondary = Color.White,
    background = RahbarColors.CanvasDark,
    onBackground = RahbarColors.TextPrimary,
    surface = RahbarColors.SurfaceCard,
    onSurface = RahbarColors.TextPrimary,
    surfaceVariant = RahbarColors.SurfaceElevated,
    onSurfaceVariant = RahbarColors.TextSecondary,
    outline = RahbarColors.BorderSubtle,
    error = RahbarColors.ErrorRose,
    onError = Color.Black
)

private val RahbarTypography = Typography(
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.3).sp
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 18.sp,
        lineHeight = 24.sp
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 17.sp
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 14.sp
    )
)

@Composable
fun RahbarTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = RahbarDarkColorScheme,
        typography = RahbarTypography,
        content = content
    )
}
