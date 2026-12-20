package com.rahbar.ai.core.network

import com.google.gson.Gson
import com.google.gson.GsonBuilder
import com.rahbar.ai.BuildConfig
import com.rahbar.ai.core.security.SessionManager
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

class ApiClientFactory(
    private val sessionManager: SessionManager
) {
    val gson: Gson = GsonBuilder().create()

    val okHttpClient: OkHttpClient by lazy {
        val builder = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(sessionManager))
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(90, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)

        if (BuildConfig.DEBUG) {
            val logging = HttpLoggingInterceptor().apply {
                level = HttpLoggingInterceptor.Level.BASIC
            }
            builder.addInterceptor(logging)
        }
        builder.build()
    }

    fun createApiService(): RahbarApiService {
        return Retrofit.Builder()
            .baseUrl(sessionManager.getBackendUrl())
            .client(okHttpClient)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()
            .create(RahbarApiService::class.java)
    }

    fun createSseChatClient(): SseChatClient {
        return SseChatClient(okHttpClient, sessionManager, gson)
    }
}
