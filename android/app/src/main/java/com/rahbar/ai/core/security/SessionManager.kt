package com.rahbar.ai.core.security

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.rahbar.ai.BuildConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Hardware-backed EncryptedSharedPreferences storage for user session tokens.
 * Never stores AI API keys or Supabase service role keys.
 */
class SessionManager(context: Context) {

    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val prefs: SharedPreferences = EncryptedSharedPreferences.create(
        context,
        PREFS_FILE,
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    private val _isLoggedIn = MutableStateFlow(getToken() != null)
    val isLoggedIn: StateFlow<Boolean> = _isLoggedIn.asStateFlow()

    fun saveSession(token: String, email: String) {
        prefs.edit()
            .putString(KEY_SESSION_TOKEN, token)
            .putString(KEY_USER_EMAIL, email)
            .apply()
        _isLoggedIn.value = true
    }

    fun getToken(): String? = prefs.getString(KEY_SESSION_TOKEN, null)

    fun getSavedEmail(): String? = prefs.getString(KEY_USER_EMAIL, null)

    fun getBackendUrl(): String {
        val saved = prefs.getString(KEY_BACKEND_URL, null)?.trim()
        val raw = if (!saved.isNullOrBlank()) saved else BuildConfig.DEFAULT_BACKEND_URL
        return if (raw.endsWith("/")) raw else "$raw/"
    }

    fun setBackendUrl(url: String) {
        val normalized = url.trim().let { if (it.endsWith("/")) it else "$it/" }
        prefs.edit().putString(KEY_BACKEND_URL, normalized).apply()
    }

    fun clearSession() {
        prefs.edit()
            .remove(KEY_SESSION_TOKEN)
            .apply()
        _isLoggedIn.value = false
    }

    companion object {
        private const val PREFS_FILE = "rahbar_secure_session"
        private const val KEY_SESSION_TOKEN = "session_token"
        private const val KEY_USER_EMAIL = "user_email"
        private const val KEY_BACKEND_URL = "backend_url"
    }
}
