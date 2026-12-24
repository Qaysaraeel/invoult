import type { ComponentType, ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router'
import { AchievementsPage } from '../features/achievements/Achievements'
import { ChatPage } from '../features/assistant/ChatPage'
import { AuthLayout } from '../features/auth/AuthLayout'
import { LoginPage } from '../features/auth/LoginPage'
import { ProtectedApp } from '../features/auth/ProtectedApp'
import { RegisterPage } from '../features/auth/RegisterPage'
import { CalendarPage } from '../features/calendar/Calendar'
import { CompetitionsPage } from '../features/competitions/CompetitionsPage'
import { HomePage } from '../features/dashboard/Home'
import { PlanPage } from '../features/plan/PlanPage'
import { StartPage } from '../features/plan/StartPage'
import { ExplorerPage } from '../features/repository/Explorer'
import { SettingsPage } from '../features/settings/Settings'
import { TasksPage } from '../features/tasks/TaskWorkspace'
import { setLanguage } from '../lib/language'
import * as pages from './pages'
import type { Page } from './route'

const route = (path: string, page: Page, Component: ComponentType): RouteObject => ({ path, Component, handle: { page } })

/** Tests pass their own shell to run without a session. */
export const createRoutes = (shell: ReactNode = <ProtectedApp />): RouteObject[] => [{
  Component: AuthLayout, children: [{ path: '/login', Component: LoginPage }, { path: '/register', Component: RegisterPage }],
}, {
  // A separate download: few people ever open it.
  path: '/admin', HydrateFallback: () => null, lazy: async () => { setLanguage('id'); return { Component: (await import('../features/admin/AdminPage')).AdminPage } },
}, {
  element: shell,
  children: [
    { path: '/', element: <Navigate to="/dashboard" replace /> },
    route('/dashboard', 'home', HomePage),
    route('/chat/:id?', 'chat', ChatPage),
    route('/innovations', 'innovations', ExplorerPage),
    route('/folders/:id', 'folder', ExplorerPage),
    route('/innovations/:id/:tab?', 'innovation', pages.InnovationPage),
    route('/competitions', 'competitions', CompetitionsPage),
    route('/competitions/:id/:tab?', 'competition', pages.CompetitionPage),
    route('/competitions/:id/entries/:entryId/:tab?', 'entry', pages.EntryPage),
    route('/tasks', 'tasks', TasksPage),
    route('/calendar', 'calendar', CalendarPage),
    route('/achievements', 'achievements', AchievementsPage),
    route('/settings', 'settings', SettingsPage),
    route('/plan', 'plan', PlanPage),
    route('/start', 'start', StartPage),
    route('*', 'notFound', pages.NotFoundPage),
  ],
}]
