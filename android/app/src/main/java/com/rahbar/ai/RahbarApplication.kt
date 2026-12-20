package com.rahbar.ai

import android.app.Application
import com.rahbar.ai.core.network.ApiClientFactory
import com.rahbar.ai.core.network.NetworkMonitor
import com.rahbar.ai.core.security.SessionManager
import com.rahbar.ai.data.repository.RahbarRepository

class RahbarApplication : Application() {

    lateinit var sessionManager: SessionManager
        private set
    lateinit var networkMonitor: NetworkMonitor
        private set
    lateinit var repository: RahbarRepository
        private set

    override fun onCreate() {
        super.onCreate()
        sessionManager = SessionManager(this)
        networkMonitor = NetworkMonitor(this)
        val apiFactory = ApiClientFactory(sessionManager)
        repository = RahbarRepository(apiFactory, sessionManager, networkMonitor)
    }
}
