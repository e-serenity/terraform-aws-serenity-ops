export type Language = 'fr' | 'en';

export type RetentionDays = 7 | 30 | 90 | 365;

export interface ModuleInfo {
  id: string;
  name: string;
  title: string;
  description: string;
  registrySource: string;
  registryUrl: string;
  githubUrl: string;
  version: string;
  isAvailable: boolean;
  isCore?: boolean;
  category: 'core' | 'secops' | 'aiops' | 'finops';
  icon: string;
}

export interface SESStateSummary {
  dmarc: 'valid' | 'invalid' | 'warning';
  spf: 'valid' | 'invalid' | 'warning';
  dkim: 'valid' | 'invalid' | 'warning';
  bounceRate: number;
  complaintRate: number;
  dedicatedIps: {
    ip: string;
    warmup: number;
    status: string;
  }[];
}

export interface EmailEvent {
  id: string;
  timestamp: string;
  type: 'HardBounce' | 'SoftBounce' | 'Complaint';
  recipient: string;
  smtpCode: string;
  reason: string;
  suggestedAction?: string;
  actionStatus?: 'PENDING' | 'APPLIED' | 'REJECTED';
}

export interface CloudWatchAlarm {
  name: string;
  state: 'ALARM' | 'OK' | 'INSUFFICIENT_DATA';
  metric: string;
  namespace: string;
  threshold: string;
  updatedAt: string;
}

export interface IncidentReport {
  id: string;
  timestamp: string;
  kind?: 'ALERT' | 'USER_REQUEST';
  source?: 'Slack (@Serenity-Ops)' | 'Web Console' | 'CloudWatch EventBridge';
  requester?: string;
  trigger: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO';
  mcpTraces: string[];
  rca: string;
  proposedAction?: {
    agent: string;
    action: string;
    target: string;
    status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
    details: string;
  };
}

export interface BotChatMessage {
  id: string;
  sender: 'user' | 'bot';
  author: string;
  channel: 'Web Console' | 'Slack #ops-alerts';
  timestamp: string;
  text: string;
  toolsUsed?: string[];
}

export interface AgentInfo {
  name: string;
  role: string;
  privilege: string;
  targetModule: string;
  tools: string[];
  writeScope?: string;
  status: 'ACTIVE' | 'STANDBY';
}

export interface AuthConfig {
  enabled: boolean;
  mode: 'cognito' | 'oidc' | 'none';
  issuer: string;
  clientId: string;
  scopes: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  logoutEndpoint: string;
  allowedGroups: string[];
}

export interface AuthUser {
  identity: string;
  email: string;
  name: string;
  groups: string[];
  canWrite: boolean;
}

export type CVESeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type CVEStatus = 'OPEN' | 'IN_PROGRESS' | 'MITIGATED' | 'NOT_APPLICABLE' | 'CLOSED';
export type CVEServiceType = 'app' | 'infra' | 'platform' | 'other';

export interface SecOpsCVE {
  id: string;
  cveId: string;
  service: string;
  serviceType: CVEServiceType;
  severity: CVESeverity;
  status: CVEStatus;
  feasible: boolean;
  feasibilityReason: string;
  packageName?: string;
  installedVersion?: string;
  fixedVersion?: string;
  ticketUrls: string[];
  source: string;
  verificationSummary: string;
  negativeFindings?: string[];
  firstSeen: string;
  updatedAt: string;
  closedAt?: string;
  updatedBy: string;
}

export interface SecOpsHistoryPoint {
  date: string;
  total: number;
  new: number;
  closed: number;
}
