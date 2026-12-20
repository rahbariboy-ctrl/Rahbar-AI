package com.rahbar.ai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.material3.windowsizeclass.ExperimentalMaterial3WindowSizeClassApi
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.material3.windowsizeclass.calculateWindowSizeClass
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.rahbar.ai.ui.components.OfflineBanner
import com.rahbar.ai.ui.screens.*
import com.rahbar.ai.ui.theme.RahbarColors
import com.rahbar.ai.ui.theme.RahbarTheme
import com.rahbar.ai.ui.viewmodel.*
import kotlinx.coroutines.launch

enum class RahbarRoute(val id: String, val label: String, val icon: ImageVector) {
    HOME("home", "Home", Icons.Rounded.Home),
    CHAT("chat", "AI Chat", Icons.Rounded.Chat),
    AGENTS("agents", "Agents", Icons.Rounded.SmartToy),
    AUTOMATION("automation", "Automation", Icons.Rounded.Schedule),
    RESEARCH("research", "Research", Icons.Rounded.TravelExplore),
    CREATIVE("creative", "Creative", Icons.Rounded.AutoAwesome),
    SOCIAL("social", "Social", Icons.Rounded.Share),
    PROJECTS("projects", "Projects", Icons.Rounded.Folder),
    NOTIFICATIONS("notifications", "Alerts", Icons.Rounded.Notifications),
    SETTINGS("settings", "Settings", Icons.Rounded.Settings)
}

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalMaterial3WindowSizeClassApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as RahbarApplication
        val vmFactory = RahbarViewModelFactory(app.repository)

        setContent {
            RahbarTheme {
                val windowSizeClass = calculateWindowSizeClass(this)
                val isWideScreen = windowSizeClass.widthSizeClass != WindowWidthSizeClass.Compact
                val isExpandedTablet = windowSizeClass.widthSizeClass == WindowWidthSizeClass.Expanded

                val authVm: AuthViewModel = viewModel(factory = vmFactory)
                val authState by authVm.uiState.collectAsStateWithLifecycle()
                val isOnline by authVm.isOnline.collectAsStateWithLifecycle()

                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = RahbarColors.CanvasDark
                ) {
                    Column(modifier = Modifier.fillMaxSize().systemBarsPadding()) {
                        if (!isOnline) {
                            OfflineBanner()
                        }

                        if (!authState.isAuthenticated) {
                            LoginScreen(
                                state = authState,
                                defaultEmail = authVm.getDefaultEmail(),
                                defaultBackendUrl = authVm.getBackendUrl(),
                                onSignIn = { email, name, url ->
                                    authVm.signIn(email, name, url)
                                }
                            )
                        } else {
                            RahbarAuthenticatedShell(
                                vmFactory = vmFactory,
                                authVm = authVm,
                                isWideScreen = isWideScreen,
                                isExpandedTablet = isExpandedTablet
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RahbarAuthenticatedShell(
    vmFactory: RahbarViewModelFactory,
    authVm: AuthViewModel,
    isWideScreen: Boolean,
    isExpandedTablet: Boolean
) {
    val authState by authVm.uiState.collectAsStateWithLifecycle()
    val homeVm: HomeViewModel = viewModel(factory = vmFactory)
    val chatVm: ChatViewModel = viewModel(factory = vmFactory)
    val agentsVm: AgentsViewModel = viewModel(factory = vmFactory)
    val automationVm: AutomationViewModel = viewModel(factory = vmFactory)
    val modulesVm: WorkspaceModulesViewModel = viewModel(factory = vmFactory)

    val homeState by homeVm.uiState.collectAsStateWithLifecycle()
    val chatState by chatVm.uiState.collectAsStateWithLifecycle()
    val agentsState by agentsVm.uiState.collectAsStateWithLifecycle()
    val automationState by automationVm.uiState.collectAsStateWithLifecycle()
    val modulesState by modulesVm.uiState.collectAsStateWithLifecycle()

    var currentRoute by remember { mutableStateOf(RahbarRoute.HOME) }
    var pendingChatPrompt by remember { mutableStateOf<String?>(null) }
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        chatVm.loadInitial()
        modulesVm.refreshAll()
    }

    val unreadNotifs = modulesState.notifications.count { !it.isRead }

    val navigateTo: (String) -> Unit = { id ->
        currentRoute = RahbarRoute.entries.firstOrNull { it.id == id } ?: RahbarRoute.HOME
    }

    val mainContent: @Composable () -> Unit = {
        Scaffold(
            containerColor = RahbarColors.CanvasDark,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = RahbarColors.CanvasDark,
                        titleContentColor = RahbarColors.TextPrimary
                    ),
                    title = {
                        Text(
                            text = "RAHBAR AI · ${currentRoute.label}",
                            style = MaterialTheme.typography.titleMedium
                        )
                    },
                    navigationIcon = {
                        if (!isExpandedTablet) {
                            IconButton(onClick = { scope.launch { drawerState.open() } }) {
                                Icon(Icons.Rounded.Menu, contentDescription = "Menu")
                            }
                        }
                    },
                    actions = {
                        IconButton(onClick = { currentRoute = RahbarRoute.NOTIFICATIONS }) {
                            BadgedBox(
                                badge = {
                                    if (unreadNotifs > 0) {
                                        Badge { Text(unreadNotifs.toString()) }
                                    }
                                }
                            ) {
                                Icon(Icons.Rounded.Notifications, contentDescription = "Notifications")
                            }
                        }
                    }
                )
            },
            bottomBar = {
                if (!isWideScreen) {
                    NavigationBar(containerColor = RahbarColors.SurfaceCard) {
                        listOf(
                            RahbarRoute.HOME,
                            RahbarRoute.CHAT,
                            RahbarRoute.AGENTS,
                            RahbarRoute.AUTOMATION,
                            RahbarRoute.SETTINGS
                        ).forEach { route ->
                            NavigationBarItem(
                                selected = currentRoute == route,
                                onClick = { currentRoute = route },
                                icon = { Icon(route.icon, contentDescription = route.label) },
                                label = { Text(route.label, maxLines = 1) }
                            )
                        }
                    }
                }
            }
        ) { innerPadding ->
            Row(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                if (isWideScreen && !isExpandedTablet) {
                    NavigationRail(containerColor = RahbarColors.SurfaceCard) {
                        RahbarRoute.entries.forEach { route ->
                            NavigationRailItem(
                                selected = currentRoute == route,
                                onClick = { currentRoute = route },
                                icon = { Icon(route.icon, contentDescription = route.label) },
                                label = { Text(route.label) }
                            )
                        }
                    }
                }

                Box(modifier = Modifier.weight(1f).fillMaxSize()) {
                    AnimatedContent(
                        targetState = currentRoute,
                        transitionSpec = { fadeIn() togetherWith fadeOut() },
                        label = "route_transition"
                    ) { route ->
                        when (route) {
                            RahbarRoute.HOME -> HomeScreen(
                                profile = authState.profile,
                                state = homeState,
                                isWideScreen = isWideScreen,
                                onRefresh = { homeVm.refresh() },
                                onAttachFile = { name, mime, b64 -> homeVm.attachFile(name, mime, b64) },
                                onRemoveAttachment = { homeVm.removeAttachment(it) },
                                onExecuteMasterCommand = { cmd -> homeVm.executeMasterCommand(cmd) },
                                onOpenChatWithPrompt = { prompt ->
                                    val homeAttachments = homeVm.consumeAttachments()
                                    if (homeAttachments.isNotEmpty()) {
                                        chatVm.attachAssets(homeAttachments)
                                    }
                                    pendingChatPrompt = prompt.ifBlank { "Analyze the attached files." }
                                    chatVm.newConversation { currentRoute = RahbarRoute.CHAT }
                                },
                                onOpenConversation = { convId ->
                                    chatVm.openConversation(convId)
                                    currentRoute = RahbarRoute.CHAT
                                },
                                onApproveTask = { homeVm.approveTask(it) },
                                onNavigateRoute = navigateTo
                            )

                            RahbarRoute.CHAT -> ChatScreen(
                                state = chatState,
                                isWideScreen = isWideScreen,
                                initialPrompt = pendingChatPrompt,
                                onConsumeInitialPrompt = { pendingChatPrompt = null },
                                onSelectConversation = { chatVm.openConversation(it) },
                                onNewConversation = { chatVm.newConversation() },
                                onSearchConversations = { chatVm.searchConversations(it) },
                                onRenameConversation = { id, t -> chatVm.renameConversation(id, t) },
                                onDeleteConversation = { chatVm.deleteConversation(it) },
                                onSelectModel = { chatVm.selectModel(it) },
                                onUploadAttachment = { n, m, b -> chatVm.uploadAttachment(n, m, b) },
                                onRemoveAttachment = { chatVm.removeAttachment(it) },
                                onSendMessage = { chatVm.sendMessage(it) },
                                onStopStreaming = { chatVm.stopStreaming() },
                                onRegenerate = { chatVm.regenerateLast(it) }
                            )

                            RahbarRoute.AGENTS -> AgentsScreen(
                                state = agentsState,
                                onRefresh = { agentsVm.refresh() },
                                onOrchestrate = { cmd, slug -> agentsVm.orchestrate(cmd, slug) },
                                onToggleAgent = { agentsVm.toggleAgent(it) },
                                onUpdateInstructions = { id, instr, mod ->
                                    agentsVm.updateInstructions(id, instr, mod)
                                }
                            )

                            RahbarRoute.AUTOMATION -> AutomationScreen(
                                state = automationState,
                                onRefresh = { automationVm.refresh() },
                                onCreateTask = { t, i, p, now -> automationVm.createTask(t, i, p, now) },
                                onApproveTask = { automationVm.approveTask(it) },
                                onRejectTask = { automationVm.rejectTask(it) },
                                onCancelTask = { automationVm.cancelTask(it) },
                                onRetryTask = { automationVm.retryTask(it) },
                                onCreateSchedule = { t, i, s, tz, p ->
                                    automationVm.createSchedule(t, i, s, tz, p)
                                },
                                onToggleSchedule = { automationVm.toggleSchedule(it) },
                                onDeleteSchedule = { automationVm.deleteSchedule(it) }
                            )

                            RahbarRoute.RESEARCH -> ResearchScreen(
                                state = modulesState,
                                onRefresh = { modulesVm.refreshAll() },
                                onRunResearch = { q, m -> modulesVm.runResearch(q, m) },
                                onSaveNotes = { id, n -> modulesVm.saveResearchNotes(id, n) }
                            )

                            RahbarRoute.CREATIVE -> CreativeStudioScreen(
                                state = modulesState,
                                onRefresh = { modulesVm.refreshAll() },
                                onCreateJob = { m, st, p -> modulesVm.createCreativeJob(m, st, p) }
                            )

                            RahbarRoute.SOCIAL -> SocialMediaScreen(
                                state = modulesState,
                                onRefresh = { modulesVm.refreshAll() },
                                onGenerateDraft = { p, t -> modulesVm.generateSocialDraft(p, t) },
                                onPublishDraft = { modulesVm.publishSocialDraft(it) }
                            )

                            RahbarRoute.PROJECTS -> ProjectsScreen(
                                state = modulesState,
                                onRefresh = { modulesVm.refreshAll() },
                                onCreateProject = { n, d, c -> modulesVm.createProject(n, d, c) },
                                onDeleteProject = { modulesVm.deleteProject(it) },
                                onOpenProjectChat = { projId ->
                                    chatVm.newConversation(projectId = projId) {
                                        currentRoute = RahbarRoute.CHAT
                                    }
                                }
                            )

                            RahbarRoute.NOTIFICATIONS -> NotificationsScreen(
                                state = modulesState,
                                onRefresh = { modulesVm.refreshAll() },
                                onMarkAllRead = { modulesVm.markAllNotificationsRead() }
                            )

                            RahbarRoute.SETTINGS -> SettingsScreen(
                                profile = authState.profile,
                                preferences = authState.preferences,
                                capabilities = authState.capabilities,
                                backendUrl = authVm.getBackendUrl(),
                                state = modulesState,
                                onRefresh = { modulesVm.refreshAll() },
                                onSaveSettings = { n, tz, l, m, req, mem, not ->
                                    modulesVm.updateProfileAndPreferences(n, tz, l, m, req, mem, not) {
                                        authVm.restoreSession()
                                    }
                                },
                                onAddMemory = { cat, c -> modulesVm.addMemory(cat, c) },
                                onDeleteMemory = { modulesVm.deleteMemory(it) },
                                onSignOut = { authVm.signOut() }
                            )
                        }
                    }
                }
            }
        }
    }

    if (isExpandedTablet) {
        PermanentNavigationDrawer(
            drawerContent = {
                ModalDrawerSheet(
                    modifier = Modifier.width(240.dp),
                    drawerContainerColor = RahbarColors.SurfaceCard
                ) {
                    DrawerMenuContent(currentRoute) { currentRoute = it }
                }
            },
            content = mainContent
        )
    } else {
        ModalNavigationDrawer(
            drawerState = drawerState,
            drawerContent = {
                ModalDrawerSheet(
                    modifier = Modifier.width(260.dp),
                    drawerContainerColor = RahbarColors.SurfaceCard
                ) {
                    DrawerMenuContent(currentRoute) {
                        currentRoute = it
                        scope.launch { drawerState.close() }
                    }
                }
            },
            content = mainContent
        )
    }
}

@Composable
private fun DrawerMenuContent(
    currentRoute: RahbarRoute,
    onSelect: (RahbarRoute) -> Unit
) {
    Column(modifier = Modifier.padding(12.dp)) {
        Text(
            text = "RAHBAR AI",
            style = MaterialTheme.typography.titleLarge,
            color = RahbarColors.TextPrimary,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 14.dp)
        )
        HorizontalDivider(color = RahbarColors.BorderSubtle)
        Spacer(modifier = Modifier.height(8.dp))
        RahbarRoute.entries.forEach { route ->
            NavigationDrawerItem(
                label = { Text(route.label) },
                icon = { Icon(route.icon, contentDescription = null) },
                selected = currentRoute == route,
                onClick = { onSelect(route) },
                modifier = Modifier.padding(vertical = 2.dp)
            )
        }
    }
}
