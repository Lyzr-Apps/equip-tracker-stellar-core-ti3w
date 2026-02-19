'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import type { AIAgentResponse } from '@/lib/aiAgent'
import { listSchedules, getSchedule, getScheduleLogs, pauseSchedule, resumeSchedule, cronToHuman, triggerScheduleNow } from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { HiOutlineSquares2X2, HiOutlineDocumentText, HiOutlineBell, HiOutlineCog6Tooth } from 'react-icons/hi2'
import { FiSend, FiDownload, FiFilter, FiSearch, FiX, FiRefreshCw, FiPlay, FiPause, FiClock, FiMapPin, FiUser, FiActivity, FiAlertTriangle, FiAlertCircle, FiInfo, FiMessageSquare } from 'react-icons/fi'

// ============================================================================
// CONSTANTS
// ============================================================================

const EQUIPMENT_STATUS_AGENT_ID = '6996e709027870ab89c64bb9'
const REPORT_GENERATOR_AGENT_ID = '6996e7093c3d09b6798f152e'
const ALERT_MONITOR_AGENT_ID = '6996e71f744b96afe6ba6abb'
const ALERT_SCHEDULE_ID = '6996e725399dfadeac37b323'

const AGENTS_INFO = [
  { id: EQUIPMENT_STATUS_AGENT_ID, name: 'Equipment Status Agent', purpose: 'Query equipment location, status, and assignments' },
  { id: REPORT_GENERATOR_AGENT_ID, name: 'Report Generator Agent', purpose: 'Generate PDF tracking reports with analysis' },
  { id: ALERT_MONITOR_AGENT_ID, name: 'Alert Monitor Agent', purpose: 'Scan for exceptions and send Outlook email alerts' },
]

type ScreenKey = 'dashboard' | 'reports' | 'alerts' | 'settings'

// ============================================================================
// INTERFACES
// ============================================================================

interface EquipmentItem {
  id: string
  name: string
  location: string
  status: 'Active' | 'Inactive' | 'Maintenance' | 'In Transit'
  assignedEmployee: string
  lastCheckin: string
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  data?: Record<string, unknown> | null
}

interface AlertItem {
  id: string
  timestamp: string
  equipmentId: string
  alertType: string
  severity: 'critical' | 'warning' | 'info'
  description: string
}

interface ReportData {
  report_title?: string
  report_type?: string
  date_range?: string
  executive_summary?: string
  location_summary?: string
  status_breakdown?: string
  employee_assignments?: string
  operational_indicators?: string
  exceptions?: string
  generated_at?: string
}

interface AlertScanData {
  scan_timestamp?: string
  total_alerts?: string
  critical_count?: string
  warning_count?: string
  info_count?: string
  alert_details?: string
  summary?: string
  email_status?: string
}

// ============================================================================
// MOCK DATA
// ============================================================================

const MOCK_EQUIPMENT: EquipmentItem[] = [
  { id: 'EQ-001', name: 'Pump Unit 47', location: 'Zone A - Wellpad 3', status: 'Active', assignedEmployee: 'James Hartley', lastCheckin: '2026-02-19 06:45' },
  { id: 'EQ-002', name: 'Crane 12', location: 'Zone B - Laydown Yard', status: 'Active', assignedEmployee: 'Maria Gonzalez', lastCheckin: '2026-02-19 07:02' },
  { id: 'EQ-003', name: 'Compressor 8', location: 'Zone A - Gas Plant', status: 'Maintenance', assignedEmployee: 'Robert Chen', lastCheckin: '2026-02-18 14:30' },
  { id: 'EQ-004', name: 'Drill Rig 3', location: 'Zone C - Pad 7', status: 'Active', assignedEmployee: 'Sarah Mitchell', lastCheckin: '2026-02-19 05:58' },
  { id: 'EQ-005', name: 'Generator Set 15', location: 'Zone B - Camp', status: 'Active', assignedEmployee: 'David Park', lastCheckin: '2026-02-19 06:30' },
  { id: 'EQ-006', name: 'Excavator 9', location: 'Zone A - Pipeline ROW', status: 'In Transit', assignedEmployee: 'Lisa Thompson', lastCheckin: '2026-02-19 04:15' },
  { id: 'EQ-007', name: 'Forklift 22', location: 'Zone B - Warehouse', status: 'Active', assignedEmployee: 'Kevin Brown', lastCheckin: '2026-02-19 07:10' },
  { id: 'EQ-008', name: 'Welding Unit 6', location: 'Zone C - Fabrication', status: 'Active', assignedEmployee: 'Amanda Rivera', lastCheckin: '2026-02-19 06:50' },
  { id: 'EQ-009', name: 'Vacuum Truck 4', location: 'Zone A - Wellpad 1', status: 'Inactive', assignedEmployee: 'Tom Williams', lastCheckin: '2026-02-17 09:00' },
  { id: 'EQ-010', name: 'Light Tower 31', location: 'Zone C - Pad 7', status: 'Active', assignedEmployee: 'Jennifer Lee', lastCheckin: '2026-02-19 07:05' },
  { id: 'EQ-011', name: 'Boom Truck 7', location: 'Zone B - Substation', status: 'Maintenance', assignedEmployee: 'Chris Davis', lastCheckin: '2026-02-18 16:20' },
  { id: 'EQ-012', name: 'Skid Steer 14', location: 'Zone A - Access Road', status: 'Active', assignedEmployee: 'Nicole Johnson', lastCheckin: '2026-02-19 06:35' },
]

const MOCK_ALERTS: AlertItem[] = [
  { id: 'AL-001', timestamp: '2026-02-19 07:02', equipmentId: 'EQ-009', alertType: 'No Check-in', severity: 'critical', description: 'Vacuum Truck 4 has not checked in for 46 hours. Last seen at Zone A - Wellpad 1.' },
  { id: 'AL-002', timestamp: '2026-02-19 06:45', equipmentId: 'EQ-003', alertType: 'Maintenance Overdue', severity: 'critical', description: 'Compressor 8 maintenance window exceeded by 12 hours. Requires immediate attention.' },
  { id: 'AL-003', timestamp: '2026-02-19 06:30', equipmentId: 'EQ-006', alertType: 'Geofence Exit', severity: 'warning', description: 'Excavator 9 has exited Zone A geofence boundary during transit to Zone C.' },
  { id: 'AL-004', timestamp: '2026-02-19 06:15', equipmentId: 'EQ-011', alertType: 'Maintenance Scheduled', severity: 'info', description: 'Boom Truck 7 scheduled maintenance in progress. Expected completion 2026-02-19 18:00.' },
  { id: 'AL-005', timestamp: '2026-02-19 05:50', equipmentId: 'EQ-004', alertType: 'Fuel Level Low', severity: 'warning', description: 'Drill Rig 3 fuel level at 15%. Refueling required within 4 hours.' },
  { id: 'AL-006', timestamp: '2026-02-19 05:30', equipmentId: 'EQ-001', alertType: 'Vibration Anomaly', severity: 'warning', description: 'Pump Unit 47 showing abnormal vibration pattern on bearing 2. Monitor closely.' },
  { id: 'AL-007', timestamp: '2026-02-19 05:00', equipmentId: 'EQ-005', alertType: 'Runtime Milestone', severity: 'info', description: 'Generator Set 15 has reached 5,000 runtime hours. Schedule preventive maintenance.' },
  { id: 'AL-008', timestamp: '2026-02-19 04:30', equipmentId: 'EQ-012', alertType: 'Operator Change', severity: 'info', description: 'Skid Steer 14 operator changed from shift A to shift B. New operator: Nicole Johnson.' },
]

const SAMPLE_EQUIPMENT_RESPONSE: Record<string, unknown> = {
  equipment_id: 'EQ-001',
  equipment_name: 'Pump Unit 47',
  location: 'Zone A - Wellpad 3',
  status: 'Active',
  assigned_employee: 'James Hartley',
  last_checkin: '2026-02-19 06:45',
  summary: 'Pump Unit 47 is currently active and operating normally at Zone A - Wellpad 3. It was last checked in today at 06:45 by James Hartley.',
  details: 'The unit has been running continuously for 72 hours with no anomalies detected. Fuel level is at 68%. Next scheduled maintenance is on 2026-02-25.',
}

const SAMPLE_REPORT_RESPONSE: ReportData = {
  report_title: 'Daily Equipment Tracking Report',
  report_type: 'Daily',
  date_range: '2026-02-19',
  executive_summary: '**Fleet Overview:** 127 total assets tracked across 3 operational zones.\n\n- **Active:** 98 units (77.2%)\n- **Maintenance:** 18 units (14.2%)\n- **In Transit:** 6 units (4.7%)\n- **Inactive:** 5 units (3.9%)\n\nOverall fleet utilization is at 81.9%, up 2.3% from yesterday.',
  location_summary: '### Zone A - North Field\n- 42 assets deployed\n- 35 active, 4 maintenance, 2 transit, 1 inactive\n\n### Zone B - Central Operations\n- 48 assets deployed\n- 38 active, 7 maintenance, 2 transit, 1 inactive\n\n### Zone C - South Expansion\n- 37 assets deployed\n- 25 active, 7 maintenance, 2 transit, 3 inactive',
  status_breakdown: '**Active (98):** All units reporting normal operations. Average runtime today: 14.2 hours.\n\n**Maintenance (18):** 12 scheduled, 6 unscheduled. Average downtime: 8.5 hours.\n\n**In Transit (6):** 4 inter-zone transfers, 2 external mobilizations.\n\n**Inactive (5):** 3 pending decommission, 2 awaiting parts.',
  employee_assignments: '- **James Hartley:** Pump Unit 47, Pump Unit 48 (Zone A)\n- **Maria Gonzalez:** Crane 12, Crane 14 (Zone B)\n- **Robert Chen:** Compressor 8 - maintenance (Zone A)\n- **Sarah Mitchell:** Drill Rig 3 (Zone C)\n- 23 additional operators across all zones',
  operational_indicators: '- Fleet utilization: **81.9%**\n- MTBF (Mean Time Between Failures): **342 hours**\n- Average check-in compliance: **94.7%**\n- Fuel efficiency index: **87.3%**\n- Safety incidents today: **0**',
  exceptions: '- **EQ-009 (Vacuum Truck 4):** No check-in for 46 hours - CRITICAL\n- **EQ-003 (Compressor 8):** Maintenance overdue by 12 hours - CRITICAL\n- **EQ-006 (Excavator 9):** Geofence exit detected - WARNING\n- **EQ-004 (Drill Rig 3):** Fuel level at 15% - WARNING',
  generated_at: '2026-02-19T07:15:00Z',
}

const SAMPLE_ALERT_RESPONSE: AlertScanData = {
  scan_timestamp: '2026-02-19T07:15:00Z',
  total_alerts: '8',
  critical_count: '2',
  warning_count: '3',
  info_count: '3',
  alert_details: '### Critical Alerts\n\n1. **EQ-009 - Vacuum Truck 4:** No check-in for 46 hours. Last location: Zone A - Wellpad 1. Recommended action: Dispatch field crew for physical verification.\n\n2. **EQ-003 - Compressor 8:** Maintenance window exceeded by 12 hours. Recommended action: Escalate to maintenance supervisor.\n\n### Warning Alerts\n\n3. **EQ-006 - Excavator 9:** Geofence exit during transit. Currently between Zone A and Zone C.\n\n4. **EQ-004 - Drill Rig 3:** Fuel level at 15%. Estimated 4 hours remaining.\n\n5. **EQ-001 - Pump Unit 47:** Abnormal vibration on bearing 2. Trend increasing over last 6 hours.\n\n### Info Alerts\n\n6. **EQ-011 - Boom Truck 7:** Scheduled maintenance in progress.\n7. **EQ-005 - Generator Set 15:** 5,000 hour runtime milestone reached.\n8. **EQ-012 - Skid Steer 14:** Operator shift change completed.',
  summary: 'Scan complete. 8 alerts detected: 2 critical requiring immediate action, 3 warnings for monitoring, and 3 informational notices. Critical items: Vacuum Truck 4 missing check-in and Compressor 8 maintenance overdue.',
  email_status: 'Alert summary email sent to ops-team@company.com successfully via Outlook.',
}

// ============================================================================
// HELPERS
// ============================================================================

function parseAgentResponse(result: AIAgentResponse): Record<string, unknown> | null {
  if (!result.success) return null
  let data: unknown = result?.response?.result
  if (!data) {
    if (result.raw_response) {
      try { data = JSON.parse(result.raw_response) } catch { /* noop */ }
    }
  }
  if (typeof data === 'string') {
    try { data = JSON.parse(data) } catch { /* noop */ }
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as Record<string, unknown>
  }
  return null
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-medium text-sm mt-2 mb-0.5 text-foreground">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-sm mt-2 mb-0.5 text-foreground">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-base mt-3 mb-1 text-foreground">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm text-muted-foreground">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm text-muted-foreground">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-0.5" />
        return <p key={i} className="text-sm text-muted-foreground">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string): React.ReactNode {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold text-foreground">{part}</strong> : part
  )
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'Active': return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
    case 'Inactive': return 'bg-red-500/15 text-red-400 border-red-500/30'
    case 'Maintenance': return 'bg-amber-500/15 text-amber-400 border-amber-500/30'
    case 'In Transit': return 'bg-blue-500/15 text-blue-400 border-blue-500/30'
    default: return 'bg-muted text-muted-foreground border-border'
  }
}

function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'critical': return 'bg-red-500/15 text-red-400 border-red-500/30'
    case 'warning': return 'bg-amber-500/15 text-amber-400 border-amber-500/30'
    case 'info': return 'bg-blue-500/15 text-blue-400 border-blue-500/30'
    default: return 'bg-muted text-muted-foreground border-border'
  }
}

function getSeverityIcon(severity: string) {
  switch (severity) {
    case 'critical': return <FiAlertCircle className="w-4 h-4 text-red-400" />
    case 'warning': return <FiAlertTriangle className="w-4 h-4 text-amber-400" />
    case 'info': return <FiInfo className="w-4 h-4 text-blue-400" />
    default: return <FiInfo className="w-4 h-4 text-muted-foreground" />
  }
}

// ============================================================================
// SUB-COMPONENTS
// ============================================================================

function KpiTile({ label, value, icon, color }: { label: string; value: string | number; icon: React.ReactNode; color: string }) {
  return (
    <div className="bg-card border border-border p-3 flex items-center gap-3">
      <div className={`w-10 h-10 flex items-center justify-center ${color}`}>
        {icon}
      </div>
      <div>
        <div className="text-2xl font-semibold text-foreground leading-none">{value}</div>
        <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium border ${getStatusColor(status)}`}>
      {status}
    </span>
  )
}

function SeverityBadge({ severity }: { severity: string }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium border ${getSeverityColor(severity)}`}>
      {getSeverityIcon(severity)}
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </span>
  )
}

function EquipmentCard({ item }: { item: EquipmentItem }) {
  return (
    <div className="bg-card border border-border p-3 hover:border-primary/30 transition-colors">
      <div className="flex items-start justify-between mb-2">
        <div>
          <span className="text-xs text-muted-foreground font-medium">{item.id}</span>
          <h3 className="text-sm font-medium text-foreground leading-tight">{item.name}</h3>
        </div>
        <StatusBadge status={item.status} />
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FiMapPin className="w-3 h-3 flex-shrink-0" />
          <span className="truncate">{item.location}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FiUser className="w-3 h-3 flex-shrink-0" />
          <span>{item.assignedEmployee}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FiClock className="w-3 h-3 flex-shrink-0" />
          <span>{item.lastCheckin}</span>
        </div>
      </div>
    </div>
  )
}

function AlertCard({ alert }: { alert: AlertItem }) {
  return (
    <div className="bg-card border border-border p-3 hover:border-primary/30 transition-colors">
      <div className="flex items-start justify-between mb-1.5">
        <div className="flex items-center gap-2">
          {getSeverityIcon(alert.severity)}
          <span className="text-xs font-medium text-foreground">{alert.alertType}</span>
        </div>
        <SeverityBadge severity={alert.severity} />
      </div>
      <p className="text-xs text-muted-foreground mb-1.5 leading-relaxed">{alert.description}</p>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{alert.equipmentId}</span>
        <span>{alert.timestamp}</span>
      </div>
    </div>
  )
}

// ============================================================================
// SCREEN: DASHBOARD
// ============================================================================

function DashboardScreen({ sampleMode, sessionId, agentActivity }: { sampleMode: boolean; sessionId: string | null; agentActivity: ReturnType<typeof useLyzrAgentEvents> }) {
  const [chatOpen, setChatOpen] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  const filteredEquipment = MOCK_EQUIPMENT.filter(item => {
    const matchesSearch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase()) || item.id.toLowerCase().includes(searchQuery.toLowerCase()) || item.location.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter
    return matchesSearch && matchesStatus
  })

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [chatMessages])

  const handleChatSend = useCallback(async () => {
    if (!chatInput.trim() || chatLoading) return
    const userMsg = chatInput.trim()
    setChatInput('')
    setChatMessages(prev => [...prev, { role: 'user', content: userMsg }])
    setChatLoading(true)
    setActiveAgentId(EQUIPMENT_STATUS_AGENT_ID)
    agentActivity.setProcessing(true)

    if (sampleMode) {
      await new Promise(r => setTimeout(r, 1200))
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: String(SAMPLE_EQUIPMENT_RESPONSE.summary ?? ''),
        data: SAMPLE_EQUIPMENT_RESPONSE,
      }])
      setChatLoading(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
      return
    }

    try {
      const result = await callAIAgent(userMsg, EQUIPMENT_STATUS_AGENT_ID, { session_id: sessionId ?? undefined })
      const parsed = parseAgentResponse(result)
      const summary = parsed?.summary ?? parsed?.details ?? result?.response?.message ?? 'Response received.'
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: String(summary),
        data: parsed,
      }])
    } catch {
      setChatMessages(prev => [...prev, { role: 'assistant', content: 'Failed to get response. Please try again.' }])
    } finally {
      setChatLoading(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  }, [chatInput, chatLoading, sampleMode, sessionId, agentActivity])

  const suggestedQueries = ['Where is Pump Unit 47?', 'Show all inactive equipment', 'Who is assigned to Crane 12?']

  return (
    <div className="flex h-full">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiTile label="Total Assets" value={127} icon={<HiOutlineSquares2X2 className="w-5 h-5 text-blue-400" />} color="bg-blue-500/10" />
          <KpiTile label="Active" value={98} icon={<FiActivity className="w-5 h-5 text-emerald-400" />} color="bg-emerald-500/10" />
          <KpiTile label="Maintenance" value={18} icon={<FiRefreshCw className="w-5 h-5 text-amber-400" />} color="bg-amber-500/10" />
          <KpiTile label="Alerts" value={11} icon={<FiAlertTriangle className="w-5 h-5 text-red-400" />} color="bg-red-500/10" />
        </div>

        {/* Search and Filter */}
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by name, ID, or location..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 text-sm bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div className="relative">
            <FiFilter className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="h-8 pl-8 pr-6 text-sm bg-input border border-border text-foreground appearance-none focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="all">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Maintenance">Maintenance</option>
              <option value="In Transit">In Transit</option>
            </select>
          </div>
        </div>

        {/* Equipment Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          {filteredEquipment.map(item => (
            <EquipmentCard key={item.id} item={item} />
          ))}
          {filteredEquipment.length === 0 && (
            <div className="col-span-full text-center py-8 text-muted-foreground text-sm">No equipment matches your search.</div>
          )}
        </div>

        {/* Agent Info */}
        <div className="bg-card border border-border p-3">
          <div className="text-xs font-medium text-muted-foreground mb-2">ACTIVE AGENTS</div>
          <div className="space-y-1">
            {AGENTS_INFO.map(agent => (
              <div key={agent.id} className="flex items-center gap-2 text-xs">
                <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-emerald-400 animate-pulse' : 'bg-muted-foreground/40'}`} />
                <span className="text-foreground font-medium">{agent.name}</span>
                <span className="text-muted-foreground truncate">{agent.purpose}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Chat Panel Toggle */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed right-4 bottom-20 z-20 flex items-center gap-2 px-3 py-2 bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          <FiMessageSquare className="w-4 h-4" />
          Ask Equipment Assistant
        </button>
      )}

      {/* Chat Panel */}
      {chatOpen && (
        <div className="w-80 lg:w-96 border-l border-border bg-card flex flex-col h-full flex-shrink-0">
          <div className="flex items-center justify-between p-3 border-b border-border">
            <div className="flex items-center gap-2">
              <FiMessageSquare className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium text-foreground">Equipment Assistant</span>
            </div>
            <button onClick={() => setChatOpen(false)} className="p-1 text-muted-foreground hover:text-foreground">
              <FiX className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {chatMessages.length === 0 && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Ask about equipment status, location, or assignments:</p>
                {suggestedQueries.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => setChatInput(q)}
                    className="block w-full text-left text-xs p-2 bg-secondary border border-border text-secondary-foreground hover:border-primary/40 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {chatMessages.map((msg, i) => (
              <div key={i} className={msg.role === 'user' ? 'ml-6' : 'mr-2'}>
                <div className={`p-2.5 text-sm ${msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}>
                  {msg.role === 'assistant' ? renderMarkdown(msg.content) : msg.content}
                </div>
                {msg.data && msg.role === 'assistant' && (
                  <div className="mt-1.5 p-2 bg-muted/50 border border-border text-xs space-y-1">
                    {msg.data.equipment_id && <div className="flex justify-between"><span className="text-muted-foreground">ID:</span><span className="text-foreground">{String(msg.data.equipment_id)}</span></div>}
                    {msg.data.equipment_name && <div className="flex justify-between"><span className="text-muted-foreground">Name:</span><span className="text-foreground">{String(msg.data.equipment_name)}</span></div>}
                    {msg.data.location && <div className="flex justify-between"><span className="text-muted-foreground">Location:</span><span className="text-foreground">{String(msg.data.location)}</span></div>}
                    {msg.data.status && <div className="flex justify-between"><span className="text-muted-foreground">Status:</span><StatusBadge status={String(msg.data.status)} /></div>}
                    {msg.data.assigned_employee && <div className="flex justify-between"><span className="text-muted-foreground">Assigned:</span><span className="text-foreground">{String(msg.data.assigned_employee)}</span></div>}
                    {msg.data.last_checkin && <div className="flex justify-between"><span className="text-muted-foreground">Last Check-in:</span><span className="text-foreground">{String(msg.data.last_checkin)}</span></div>}
                    {msg.data.details && (
                      <div className="pt-1 border-t border-border">
                        <span className="text-muted-foreground">Details:</span>
                        <p className="text-foreground mt-0.5">{String(msg.data.details)}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {chatLoading && (
              <div className="flex items-center gap-2 p-2 text-sm text-muted-foreground">
                <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                Querying equipment data...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-3 border-t border-border">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleChatSend() }}
                placeholder="Ask about equipment..."
                className="flex-1 h-8 px-3 text-sm bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                disabled={chatLoading}
              />
              <button
                onClick={handleChatSend}
                disabled={chatLoading || !chatInput.trim()}
                className="h-8 w-8 flex items-center justify-center bg-primary text-primary-foreground disabled:opacity-40 hover:bg-primary/90 transition-colors"
              >
                <FiSend className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// SCREEN: REPORTS
// ============================================================================

function ReportsScreen({ sampleMode, sessionId, agentActivity }: { sampleMode: boolean; sessionId: string | null; agentActivity: ReturnType<typeof useLyzrAgentEvents> }) {
  const [reportType, setReportType] = useState<'Daily' | 'Weekly' | 'Custom'>('Daily')
  const [startDate, setStartDate] = useState('2026-02-19')
  const [endDate, setEndDate] = useState('2026-02-19')
  const [loading, setLoading] = useState(false)
  const [reportData, setReportData] = useState<ReportData | null>(null)
  const [artifactFiles, setArtifactFiles] = useState<Array<{ file_url: string; name: string; format_type: string }>>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleGenerate = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    setReportData(null)
    setArtifactFiles([])
    agentActivity.setProcessing(true)

    if (sampleMode) {
      await new Promise(r => setTimeout(r, 2000))
      setReportData(SAMPLE_REPORT_RESPONSE)
      setLoading(false)
      agentActivity.setProcessing(false)
      return
    }

    try {
      const dateRange = reportType === 'Custom' ? `from ${startDate} to ${endDate}` : reportType === 'Weekly' ? `weekly ending ${endDate}` : `for ${startDate}`
      const prompt = `Generate a ${reportType} equipment tracking report ${dateRange}. Include executive summary, location summary, status breakdown, employee assignments, operational indicators, and exceptions.`
      const result = await callAIAgent(prompt, REPORT_GENERATOR_AGENT_ID, { session_id: sessionId ?? undefined })
      const parsed = parseAgentResponse(result)
      if (parsed) {
        setReportData(parsed as unknown as ReportData)
      } else {
        setErrorMsg('Could not parse report data from agent response.')
      }
      const files = Array.isArray(result?.module_outputs?.artifact_files) ? result.module_outputs!.artifact_files : []
      setArtifactFiles(files.map(f => ({ file_url: f.file_url ?? '', name: f.name ?? 'report', format_type: f.format_type ?? 'pdf' })))
    } catch {
      setErrorMsg('Failed to generate report. Please try again.')
    } finally {
      setLoading(false)
      agentActivity.setProcessing(false)
    }
  }, [reportType, startDate, endDate, sampleMode, sessionId, agentActivity])

  return (
    <div className="flex h-full">
      {/* Config Panel */}
      <div className="w-72 border-r border-border p-4 space-y-4 overflow-y-auto flex-shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-foreground mb-3">Report Configuration</h2>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1.5">Report Type</label>
              <div className="space-y-1">
                {(['Daily', 'Weekly', 'Custom'] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setReportType(t)}
                    className={`w-full text-left px-3 py-1.5 text-sm border transition-colors ${reportType === t ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-secondary border-border text-secondary-foreground hover:border-primary/20'}`}
                  >
                    {t} Summary
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1.5">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full h-8 px-2 text-sm bg-input border border-border text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            {reportType === 'Custom' && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full h-8 px-2 text-sm bg-input border border-border text-foreground focus:outline-none focus:border-primary"
                />
              </div>
            )}

            <button
              onClick={handleGenerate}
              disabled={loading}
              className="w-full h-9 flex items-center justify-center gap-2 bg-primary text-primary-foreground text-sm font-medium disabled:opacity-40 hover:bg-primary/90 transition-colors"
            >
              {loading ? <><FiRefreshCw className="w-3.5 h-3.5 animate-spin" /> Generating...</> : <><HiOutlineDocumentText className="w-4 h-4" /> Generate Report</>}
            </button>
          </div>
        </div>

        {artifactFiles.length > 0 && (
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">Downloads</label>
            <div className="space-y-1">
              {artifactFiles.map((f, i) => (
                <a
                  key={i}
                  href={f.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-3 py-2 bg-secondary border border-border text-sm text-secondary-foreground hover:border-primary/40 transition-colors"
                >
                  <FiDownload className="w-3.5 h-3.5" />
                  <span className="truncate">{f.name}</span>
                  <span className="text-xs text-muted-foreground ml-auto">{f.format_type.toUpperCase()}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Report Preview */}
      <div className="flex-1 overflow-y-auto p-4">
        {errorMsg && (
          <div className="p-3 mb-4 bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{errorMsg}</div>
        )}

        {loading && (
          <div className="space-y-3">
            <div className="animate-pulse bg-muted h-6 w-64" />
            <div className="animate-pulse bg-muted h-4 w-48" />
            <div className="animate-pulse bg-muted h-32 w-full mt-4" />
            <div className="animate-pulse bg-muted h-24 w-full" />
            <div className="animate-pulse bg-muted h-24 w-full" />
          </div>
        )}

        {!loading && !reportData && !errorMsg && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <HiOutlineDocumentText className="w-12 h-12 text-muted-foreground/30 mb-3" />
            <p className="text-sm text-muted-foreground">Configure report parameters and click Generate to create a tracking report.</p>
          </div>
        )}

        {!loading && reportData && (
          <div className="space-y-4">
            <div className="border-b border-border pb-3">
              <h2 className="text-lg font-semibold text-foreground">{reportData.report_title ?? 'Equipment Tracking Report'}</h2>
              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                <span>{reportData.report_type ?? reportType} Report</span>
                <span>|</span>
                <span>{reportData.date_range ?? startDate}</span>
                {reportData.generated_at && <><span>|</span><span>Generated: {reportData.generated_at}</span></>}
              </div>
            </div>

            {reportData.executive_summary && (
              <div className="bg-card border border-border p-3">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Executive Summary</h3>
                {renderMarkdown(reportData.executive_summary)}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {reportData.location_summary && (
                <div className="bg-card border border-border p-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Location Summary</h3>
                  {renderMarkdown(reportData.location_summary)}
                </div>
              )}
              {reportData.status_breakdown && (
                <div className="bg-card border border-border p-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Status Breakdown</h3>
                  {renderMarkdown(reportData.status_breakdown)}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {reportData.employee_assignments && (
                <div className="bg-card border border-border p-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Employee Assignments</h3>
                  {renderMarkdown(reportData.employee_assignments)}
                </div>
              )}
              {reportData.operational_indicators && (
                <div className="bg-card border border-border p-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Operational Indicators</h3>
                  {renderMarkdown(reportData.operational_indicators)}
                </div>
              )}
            </div>

            {reportData.exceptions && (
              <div className="bg-card border border-red-500/20 p-3">
                <h3 className="text-xs font-semibold text-red-400 uppercase tracking-wide mb-2">Exceptions</h3>
                {renderMarkdown(reportData.exceptions)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// SCREEN: ALERTS
// ============================================================================

function AlertsScreen({ sampleMode, sessionId, agentActivity }: { sampleMode: boolean; sessionId: string | null; agentActivity: ReturnType<typeof useLyzrAgentEvents> }) {
  const [loading, setLoading] = useState(false)
  const [alertScanResult, setAlertScanResult] = useState<AlertScanData | null>(null)
  const [recipientEmail, setRecipientEmail] = useState('ops-team@company.com')
  const [showEmailInput, setShowEmailInput] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [severityFilter, setSeverityFilter] = useState<string>('all')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const filteredAlerts = MOCK_ALERTS.filter(a => severityFilter === 'all' || a.severity === severityFilter)

  const criticalCount = MOCK_ALERTS.filter(a => a.severity === 'critical').length
  const warningCount = MOCK_ALERTS.filter(a => a.severity === 'warning').length
  const infoCount = MOCK_ALERTS.filter(a => a.severity === 'info').length

  const handleRunScan = useCallback(async () => {
    if (!recipientEmail.trim()) {
      setShowEmailInput(true)
      return
    }
    setLoading(true)
    setErrorMsg(null)
    setAlertScanResult(null)
    setStatusMsg(null)
    agentActivity.setProcessing(true)

    if (sampleMode) {
      await new Promise(r => setTimeout(r, 2000))
      setAlertScanResult(SAMPLE_ALERT_RESPONSE)
      setStatusMsg('Alert scan complete. Results sent via Outlook email.')
      setLoading(false)
      agentActivity.setProcessing(false)
      return
    }

    try {
      const prompt = `Run an equipment alert scan. Check all equipment for exceptions including: missing check-ins (>24 hours), maintenance overdue, geofence violations, low fuel, and anomalies. Send the alert summary via Outlook email to ${recipientEmail}.`
      const result = await callAIAgent(prompt, ALERT_MONITOR_AGENT_ID, { session_id: sessionId ?? undefined })
      const parsed = parseAgentResponse(result)
      if (parsed) {
        setAlertScanResult(parsed as unknown as AlertScanData)
        setStatusMsg('Alert scan complete.')
      } else {
        setErrorMsg('Could not parse alert scan results.')
      }
    } catch {
      setErrorMsg('Failed to run alert scan. Please try again.')
    } finally {
      setLoading(false)
      agentActivity.setProcessing(false)
    }
  }, [recipientEmail, sampleMode, sessionId, agentActivity])

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Alert Summary Bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 border border-red-500/30">
          <FiAlertCircle className="w-4 h-4 text-red-400" />
          <span className="text-sm font-medium text-red-400">{alertScanResult?.critical_count ?? criticalCount} Critical</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/30">
          <FiAlertTriangle className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-medium text-amber-400">{alertScanResult?.warning_count ?? warningCount} Warning</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/10 border border-blue-500/30">
          <FiInfo className="w-4 h-4 text-blue-400" />
          <span className="text-sm font-medium text-blue-400">{alertScanResult?.info_count ?? infoCount} Info</span>
        </div>
        <div className="ml-auto">
          <select
            value={severityFilter}
            onChange={e => setSeverityFilter(e.target.value)}
            className="h-8 px-2 text-sm bg-input border border-border text-foreground appearance-none focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
        </div>
      </div>

      {/* Email Recipient + Scan Button */}
      <div className="flex items-center gap-2 flex-wrap">
        {showEmailInput ? (
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground whitespace-nowrap">Send To:</label>
            <input
              type="email"
              value={recipientEmail}
              onChange={e => setRecipientEmail(e.target.value)}
              placeholder="ops-team@company.com"
              className="h-8 w-56 px-2 text-sm bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
        ) : (
          <button
            onClick={() => setShowEmailInput(true)}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Recipient: {recipientEmail}
          </button>
        )}
        <button
          onClick={handleRunScan}
          disabled={loading}
          className="ml-auto flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground text-sm font-medium disabled:opacity-40 hover:bg-primary/90 transition-colors"
        >
          {loading ? <><FiRefreshCw className="w-3.5 h-3.5 animate-spin" /> Scanning...</> : <><FiActivity className="w-4 h-4" /> Run Alert Scan</>}
        </button>
      </div>

      {statusMsg && <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm">{statusMsg}</div>}
      {errorMsg && <div className="p-2 bg-red-500/10 border border-red-500/30 text-red-400 text-sm">{errorMsg}</div>}

      {/* Scan Result */}
      {alertScanResult && (
        <div className="bg-card border border-border p-3 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Scan Results</h3>
            <span className="text-xs text-muted-foreground">{alertScanResult.scan_timestamp ?? ''}</span>
          </div>
          {alertScanResult.summary && (
            <div className="text-sm text-muted-foreground">{renderMarkdown(alertScanResult.summary)}</div>
          )}
          {alertScanResult.alert_details && (
            <div className="border-t border-border pt-2">
              {renderMarkdown(alertScanResult.alert_details)}
            </div>
          )}
          {alertScanResult.email_status && (
            <div className="flex items-center gap-2 pt-2 border-t border-border text-xs text-muted-foreground">
              <FiMessageSquare className="w-3.5 h-3.5 text-emerald-400" />
              {alertScanResult.email_status}
            </div>
          )}
        </div>
      )}

      {/* Alert Feed */}
      <div>
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Alert History</h3>
        <div className="space-y-2">
          {filteredAlerts.map(alert => (
            <AlertCard key={alert.id} alert={alert} />
          ))}
          {filteredAlerts.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">No alerts match the selected filter.</div>
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// SCREEN: SETTINGS
// ============================================================================

function SettingsScreen() {
  const [recipientEmailSetting, setRecipientEmailSetting] = useState('ops-team@company.com')
  const [thresholdHours, setThresholdHours] = useState('24')
  const [fuelThreshold, setFuelThreshold] = useState('20')
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [logs, setLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [toggleLoading, setToggleLoading] = useState(false)
  const [triggerLoading, setTriggerLoading] = useState(false)
  const [triggerMsg, setTriggerMsg] = useState<string | null>(null)

  const loadScheduleData = useCallback(async () => {
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      const result = await listSchedules()
      if (result.success && Array.isArray(result.schedules)) {
        const found = result.schedules.find((s: Schedule) => s.id === ALERT_SCHEDULE_ID)
        if (found) {
          setScheduleData(found)
        } else if (result.schedules.length > 0) {
          setScheduleData(result.schedules[0])
        }
      } else {
        const single = await getSchedule(ALERT_SCHEDULE_ID)
        if (single.success && single.schedule) {
          setScheduleData(single.schedule)
        } else {
          setScheduleError('Could not load schedule data.')
        }
      }
    } catch {
      setScheduleError('Failed to load schedule.')
    } finally {
      setScheduleLoading(false)
    }
  }, [])

  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    try {
      const result = await getScheduleLogs(ALERT_SCHEDULE_ID, { limit: 10 })
      if (result.success && Array.isArray(result.executions)) {
        setLogs(result.executions)
      }
    } catch {
      // Ignore log loading errors
    } finally {
      setLogsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadScheduleData()
    loadLogs()
  }, [loadScheduleData, loadLogs])

  useEffect(() => {
    try {
      const stored = localStorage.getItem('eq_tracker_prefs')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed.recipientEmail) setRecipientEmailSetting(parsed.recipientEmail)
        if (parsed.thresholdHours) setThresholdHours(parsed.thresholdHours)
        if (parsed.fuelThreshold) setFuelThreshold(parsed.fuelThreshold)
      }
    } catch {
      // Ignore
    }
  }, [])

  const handleToggleSchedule = useCallback(async () => {
    if (!scheduleData) return
    setToggleLoading(true)
    try {
      if (scheduleData.is_active) {
        await pauseSchedule(scheduleData.id)
      } else {
        await resumeSchedule(scheduleData.id)
      }
      await loadScheduleData()
    } catch {
      setScheduleError('Failed to toggle schedule.')
    } finally {
      setToggleLoading(false)
    }
  }, [scheduleData, loadScheduleData])

  const handleTriggerNow = useCallback(async () => {
    setTriggerLoading(true)
    setTriggerMsg(null)
    try {
      const result = await triggerScheduleNow(ALERT_SCHEDULE_ID)
      if (result.success) {
        setTriggerMsg('Schedule triggered. Execution may take a few moments.')
      } else {
        setTriggerMsg('Failed to trigger schedule: ' + (result.error ?? 'Unknown error'))
      }
    } catch {
      setTriggerMsg('Failed to trigger schedule.')
    } finally {
      setTriggerLoading(false)
    }
  }, [])

  const handleSavePrefs = useCallback(() => {
    try {
      localStorage.setItem('eq_tracker_prefs', JSON.stringify({
        recipientEmail: recipientEmailSetting,
        thresholdHours,
        fuelThreshold,
      }))
      setSavedMsg('Preferences saved.')
      const timer = setTimeout(() => setSavedMsg(null), 3000)
      return () => clearTimeout(timer)
    } catch {
      setSavedMsg('Could not save preferences.')
    }
  }, [recipientEmailSetting, thresholdHours, fuelThreshold])

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4 max-w-3xl">
      <h2 className="text-lg font-semibold text-foreground">Settings</h2>

      {/* Outlook Email Configuration */}
      <div className="bg-card border border-border p-4 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Outlook Email Configuration</h3>
        <p className="text-xs text-muted-foreground">Configure the recipient email address where alert notifications will be delivered via Outlook.</p>
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Recipient Email</label>
          <input
            type="email"
            value={recipientEmailSetting}
            onChange={e => setRecipientEmailSetting(e.target.value)}
            placeholder="ops-team@company.com"
            className="w-full max-w-xs h-8 px-3 text-sm bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Schedule Management */}
      <div className="bg-card border border-border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Alert Monitor Schedule</h3>
          <button
            onClick={loadScheduleData}
            disabled={scheduleLoading}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
          >
            <FiRefreshCw className={`w-3 h-3 ${scheduleLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {scheduleError && <div className="p-2 bg-red-500/10 border border-red-500/30 text-red-400 text-xs">{scheduleError}</div>}

        {scheduleLoading && !scheduleData && (
          <div className="space-y-2">
            <div className="animate-pulse bg-muted h-4 w-48" />
            <div className="animate-pulse bg-muted h-4 w-32" />
          </div>
        )}

        {scheduleData && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-xs text-muted-foreground block">Schedule</span>
                <span className="text-foreground">{scheduleData.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'Unknown'}</span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Timezone</span>
                <span className="text-foreground">{scheduleData.timezone ?? 'America/Chicago'}</span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Status</span>
                <span className={`inline-flex items-center gap-1.5 ${scheduleData.is_active ? 'text-emerald-400' : 'text-amber-400'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${scheduleData.is_active ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  {scheduleData.is_active ? 'Active' : 'Paused'}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Next Run</span>
                <span className="text-foreground text-xs">{scheduleData.next_run_time ?? 'N/A'}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-border">
              <button
                onClick={handleToggleSchedule}
                disabled={toggleLoading}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors ${scheduleData.is_active ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25'}`}
              >
                {toggleLoading ? <FiRefreshCw className="w-3.5 h-3.5 animate-spin" /> : scheduleData.is_active ? <FiPause className="w-3.5 h-3.5" /> : <FiPlay className="w-3.5 h-3.5" />}
                {scheduleData.is_active ? 'Pause Schedule' : 'Resume Schedule'}
              </button>
              <button
                onClick={handleTriggerNow}
                disabled={triggerLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-primary/15 text-primary border border-primary/30 hover:bg-primary/25 transition-colors"
              >
                {triggerLoading ? <FiRefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FiPlay className="w-3.5 h-3.5" />}
                Run Now
              </button>
            </div>
            {triggerMsg && <div className="text-xs text-muted-foreground">{triggerMsg}</div>}
          </div>
        )}

        {!scheduleLoading && !scheduleData && !scheduleError && (
          <div className="text-xs text-muted-foreground">
            <p>Schedule ID: {ALERT_SCHEDULE_ID}</p>
            <p>Cron: {cronToHuman('0 7 * * *')} (America/Chicago)</p>
          </div>
        )}

        {/* Run History */}
        <div className="pt-3 border-t border-border">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Run History</h4>
            <button onClick={loadLogs} disabled={logsLoading} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
              <FiRefreshCw className={`w-3 h-3 ${logsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {logsLoading && logs.length === 0 && (
            <div className="space-y-1">
              <div className="animate-pulse bg-muted h-6 w-full" />
              <div className="animate-pulse bg-muted h-6 w-full" />
            </div>
          )}

          {logs.length === 0 && !logsLoading && (
            <p className="text-xs text-muted-foreground">No execution logs available yet.</p>
          )}

          {logs.length > 0 && (
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {logs.map((log, i) => (
                <div key={log.id || i} className="flex items-center justify-between px-2 py-1.5 text-xs bg-secondary border border-border">
                  <div className="flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full ${log.success ? 'bg-emerald-400' : 'bg-red-400'}`} />
                    <span className="text-muted-foreground">{log.executed_at ?? 'Unknown'}</span>
                  </div>
                  <span className={log.success ? 'text-emerald-400' : 'text-red-400'}>{log.success ? 'Success' : 'Failed'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Threshold Settings */}
      <div className="bg-card border border-border p-4 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Alert Thresholds</h3>
        <p className="text-xs text-muted-foreground">Define exception criteria for automated monitoring.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">No Check-in Alert (hours)</label>
            <input
              type="number"
              value={thresholdHours}
              onChange={e => setThresholdHours(e.target.value)}
              min="1"
              className="w-full h-8 px-3 text-sm bg-input border border-border text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Low Fuel Alert (%)</label>
            <input
              type="number"
              value={fuelThreshold}
              onChange={e => setFuelThreshold(e.target.value)}
              min="1"
              max="100"
              className="w-full h-8 px-3 text-sm bg-input border border-border text-foreground focus:outline-none focus:border-primary"
            />
          </div>
        </div>
        <button
          onClick={handleSavePrefs}
          className="px-4 py-1.5 bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          Save Preferences
        </button>
        {savedMsg && <p className="text-xs text-emerald-400">{savedMsg}</p>}
      </div>

      {/* Data Source Config */}
      <div className="bg-card border border-border p-4 space-y-2">
        <h3 className="text-sm font-semibold text-foreground">Data Source Configuration</h3>
        <p className="text-xs text-muted-foreground">Equipment tracking data is managed through the Lyzr Agent platform. Custom MCP integrations, IoT data sources, and ERP connectors can be configured post-deployment through the agent configuration panel.</p>
        <div className="flex items-center gap-2 px-3 py-2 bg-secondary border border-border text-xs text-muted-foreground">
          <FiInfo className="w-3.5 h-3.5 flex-shrink-0" />
          Contact your platform administrator to configure additional data sources.
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function Page() {
  const [activeScreen, setActiveScreen] = useState<ScreenKey>('dashboard')
  const [sampleMode, setSampleMode] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)

  useEffect(() => {
    setSessionId('session_' + Math.random().toString(36).substring(2, 15))
  }, [])

  const agentActivity = useLyzrAgentEvents(sessionId)

  const navItems: { key: ScreenKey; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: <HiOutlineSquares2X2 className="w-5 h-5" /> },
    { key: 'reports', label: 'Reports', icon: <HiOutlineDocumentText className="w-5 h-5" /> },
    { key: 'alerts', label: 'Alerts', icon: <HiOutlineBell className="w-5 h-5" /> },
    { key: 'settings', label: 'Settings', icon: <HiOutlineCog6Tooth className="w-5 h-5" /> },
  ]

  return (
    <div className="flex h-screen bg-background text-foreground font-sans overflow-hidden">
      {/* Left Sidebar */}
      <div className="w-14 lg:w-48 flex-shrink-0 border-r flex flex-col" style={{ background: 'hsl(220, 24%, 8%)', borderColor: 'hsl(220, 18%, 15%)' }}>
        <div className="h-12 flex items-center px-3 border-b" style={{ borderColor: 'hsl(220, 18%, 15%)' }}>
          <FiActivity className="w-5 h-5 text-primary flex-shrink-0" />
          <span className="ml-2 text-sm font-semibold text-foreground hidden lg:block truncate">Equipment Tracker</span>
        </div>

        <nav className="flex-1 py-2">
          {navItems.map(item => (
            <button
              key={item.key}
              onClick={() => setActiveScreen(item.key)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors border-l-2 ${activeScreen === item.key ? 'border-primary text-primary' : 'border-transparent text-foreground/70 hover:text-foreground'}`}
              style={activeScreen === item.key ? { background: 'hsl(220, 15%, 15%)' } : undefined}
            >
              <span className="flex-shrink-0">{item.icon}</span>
              <span className="hidden lg:block">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-2 border-t" style={{ borderColor: 'hsl(220, 18%, 15%)' }}>
          <div className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${agentActivity.isProcessing ? 'bg-emerald-400 animate-pulse' : 'bg-muted-foreground/30'}`} />
            <span className="text-[10px] text-muted-foreground hidden lg:block">{agentActivity.isProcessing ? 'Processing...' : 'Ready'}</span>
          </div>
        </div>
      </div>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <div className="h-12 flex items-center justify-between px-4 border-b border-border bg-card flex-shrink-0">
          <h1 className="text-sm font-semibold text-foreground">
            {activeScreen === 'dashboard' && 'Dashboard'}
            {activeScreen === 'reports' && 'Reports'}
            {activeScreen === 'alerts' && 'Alerts'}
            {activeScreen === 'settings' && 'Settings'}
          </h1>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Sample Data</span>
              <button
                onClick={() => setSampleMode(!sampleMode)}
                className={`relative w-9 h-5 rounded-full transition-colors ${sampleMode ? 'bg-primary' : 'bg-muted'}`}
                role="switch"
                aria-checked={sampleMode}
              >
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${sampleMode ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
            </div>

            <button className="relative p-1.5 text-muted-foreground hover:text-foreground transition-colors">
              <HiOutlineBell className="w-5 h-5" />
              <span className="absolute top-0.5 right-0.5 w-2 h-2 bg-red-500 rounded-full" />
            </button>

            <div className="w-7 h-7 bg-primary/20 flex items-center justify-center text-xs font-medium text-primary">
              OP
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0">
          {activeScreen === 'dashboard' && <DashboardScreen sampleMode={sampleMode} sessionId={sessionId} agentActivity={agentActivity} />}
          {activeScreen === 'reports' && <ReportsScreen sampleMode={sampleMode} sessionId={sessionId} agentActivity={agentActivity} />}
          {activeScreen === 'alerts' && <AlertsScreen sampleMode={sampleMode} sessionId={sessionId} agentActivity={agentActivity} />}
          {activeScreen === 'settings' && <SettingsScreen />}
        </div>
      </div>

      {/* Agent Activity Panel */}
      <AgentActivityPanel
        isConnected={agentActivity.isConnected}
        events={agentActivity.events}
        thinkingEvents={agentActivity.thinkingEvents}
        lastThinkingMessage={agentActivity.lastThinkingMessage}
        activeAgentId={agentActivity.activeAgentId}
        activeAgentName={agentActivity.activeAgentName}
        isProcessing={agentActivity.isProcessing}
      />
    </div>
  )
}
