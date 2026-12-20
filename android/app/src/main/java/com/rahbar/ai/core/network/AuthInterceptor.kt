package com.rahbar.ai.core.network

import com.rahbar.ai.core.security.SessionManager
import okhttp3.Interceptor
import okhttp3.Response

class AuthInterceptor(
    private val sessionManager: SessionManager
) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val token = sessionManager.getToken()

        val request = if (!token.isNullOrBlank()) {
            original.newBuilder()
                .header("Authorization", "Bearer $token")
                .header("Accept", "application/json")
                .build()
        } else {
            original.newBuilder()
                .header("Accept", "application/json")
                .build()
        }

        val response = chain.proceed(request)
        if (response.code == 401 && !original.url.encodedPath.endsWith("/auth/login")) {
            sessionManager.clearSession()
        }
        return response
    }
}
