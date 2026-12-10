import {
  Activity,
  Building2,
  ClipboardList,
  Crosshair,
  Globe,
  FileText,
  FolderOpen,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Settings,
  Target,
  Users,
} from 'lucide-react'
import type { NavItem } from './AppShell'

export const adminNav: NavItem[] = [
  { to: '/scan', label: 'Read a site', icon: <Globe size={18} /> },
  { to: '/admin', label: 'Overview', icon: <LayoutDashboard size={18} /> },
  { to: '/admin/clients', label: 'Clients', icon: <Users size={18} /> },
  { to: '/admin/businesses', label: 'Businesses', icon: <Building2 size={18} /> },
  { to: '/admin/audits', label: 'Audits', icon: <ClipboardList size={18} /> },
  { to: '/admin/action-plans', label: 'Action Plans', icon: <ListChecks size={18} /> },
  { to: '/admin/reports', label: 'Reports', icon: <FileText size={18} /> },
  { to: '/admin/activity', label: 'Activity Log', icon: <Activity size={18} /> },
  { to: '/admin/settings', label: 'Settings', icon: <Settings size={18} /> },
]

export const clientNav: NavItem[] = [
  { to: '/workspace', label: 'Overview', icon: <LayoutDashboard size={18} /> },
  { to: '/workspace/profile', label: 'Business Profile', icon: <Building2 size={18} /> },
  { to: '/workspace/audits', label: 'Audit Results', icon: <ClipboardList size={18} /> },
  { to: '/workspace/recommendations', label: 'Recommendations', icon: <Target size={18} /> },
  { to: '/workspace/action-plan', label: 'Action Plan', icon: <ListChecks size={18} /> },
  { to: '/workspace/competitors', label: 'Competitors', icon: <Crosshair size={18} /> },
  { to: '/workspace/documents', label: 'Documents', icon: <FolderOpen size={18} /> },
  { to: '/workspace/messages', label: 'Messages', icon: <MessageSquare size={18} /> },
  { to: '/workspace/reports', label: 'Reports', icon: <FileText size={18} /> },
]
