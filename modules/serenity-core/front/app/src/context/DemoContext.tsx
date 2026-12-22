import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Language,
  RetentionDays,
  ModuleInfo,
  SESStateSummary,
  EmailEvent,
  CloudWatchAlarm,
  IncidentReport,
  BotChatMessage,
  AgentInfo,
  AuthConfig,
  AuthUser,
  SecOpsCVE,
  SecOpsHistoryPoint,
} from '../types';
import {
  StoredAuthSession,
  loadStoredSession,
  clearStoredSession,
  isSessionValid,
  startOidcLogin,
  exchangeAuthorizationCode,
  refreshOidcSession,
  buildLogoutUrl,
} from '../utils/oidcAuth';

export const getModuleCatalog = (lang: Language): ModuleInfo[] => [
  {
    id: 'serenity-core',
    name: 'serenity-core',
    title: 'Serenity Core',
    description:
      lang === 'fr'
        ? 'Socle central Terraform : registre DynamoDB Hub (serenity-ops-hub), Dashboard CloudFront OAC + Lambda Live API.'
        : 'Core Terraform foundation: DynamoDB Hub registry (serenity-ops-hub), CloudFront OAC Dashboard + Live API Lambda.',
    registrySource: 'e-serenity/serenity-ops/aws//modules/serenity-core',
    registryUrl:
      'https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-core',
    githubUrl:
      'https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/modules/serenity-core',
    version: '0.1.5',
    isAvailable: true,
    isCore: true,
    category: 'core',
    icon: 'Shield',
  },
  {
    id: 'serenity-bot',
    name: 'serenity-bot',
    title: 'Serenity Bot',
    description:
      lang === 'fr'
        ? 'Bot IA autonome (AWS Bedrock Amazon Ergo + fallback Claude Sonnet + Slack Socket Mode) déployable seul ou couplé à Serenity-Ops. Corrèle AWS et vos intégrations Terraform (GitLab, GitHub, Datadog, Grafana, MCP...).'
        : 'Autonomous AI Bot (AWS Bedrock Amazon Ergo + Claude Sonnet fallback + Slack Socket Mode) deployable standalone or coupled with Serenity-Ops. Correlates AWS with your Terraform integrations (GitLab, GitHub, Datadog, Grafana, MCP...).',
    registrySource: 'e-serenity/serenity-ops/aws//modules/serenity-bot',
    registryUrl:
      'https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-bot',
    githubUrl:
      'https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/modules/serenity-bot',
    version: '0.1.5',
    isAvailable: true,
    category: 'aiops',
    icon: 'Bot',
  },
  {
    id: 'serenity-cloudwatch',
    name: 'serenity-cloudwatch',
    title:
      lang === 'fr'
        ? 'Gestion d’Alarmes CloudWatch'
        : 'CloudWatch Alarm Management',
    description:
      lang === 'fr'
        ? 'Centralisation de l’alerting CloudWatch (EventBridge/SNS/Slack), synchronisation Hub temps réel et création/suppression d’alarmes via le sous-agent scopé serenity-agent-cw.'
        : 'Centralized CloudWatch alerting (EventBridge/SNS/Slack), real-time Hub sync, and alarm creation/deletion via the tag-scoped serenity-agent-cw sub-agent.',
    registrySource: 'e-serenity/serenity-ops/aws//modules/serenity-cloudwatch',
    registryUrl:
      'https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-cloudwatch',
    githubUrl:
      'https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/modules/serenity-cloudwatch',
    version: '0.1.5',
    isAvailable: true,
    category: 'aiops',
    icon: 'Activity',
  },
  {
    id: 'serenity-secops',
    name: 'serenity-secops',
    title: lang === 'fr' ? 'SecOps & Suivi CVE' : 'SecOps & CVE Tracking',
    description:
      lang === 'fr'
        ? 'Sous-agent autonome serenity-agent-secops recevant les alertes CVE Slack, vérifiant leur faisabilité et maintenant une table DynamoDB dédiée avec vue par service et historique.'
        : 'Autonomous serenity-agent-secops sub-agent verifying Slack CVE alerts, assessing patch feasibility, and maintaining a dedicated DynamoDB table with per-service and historical graphs.',
    registrySource: 'e-serenity/serenity-ops/aws//modules/serenity-secops',
    registryUrl:
      'https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-secops',
    githubUrl:
      'https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/modules/serenity-secops',
    version: '0.1.5',
    isAvailable: true,
    category: 'secops',
    icon: 'ShieldAlert',
  },
  {
    id: 'serenity-ses',
    name: 'serenity-ses',
    title:
      lang === 'fr'
        ? 'Délivrabilité & IP Dédiées SES'
        : 'SES Deliverability & Dedicated IPs',
    description:
      lang === 'fr'
        ? 'Pool d’IP dédiées gérées, warming automatique, monitoring DMARC/SPF/DKIM et traitement IA des retours d’emails.'
        : 'Managed dedicated IP pool, automated IP warm-up, DMARC/SPF/DKIM monitoring and AI-driven bounce & complaint handling.',
    registrySource: 'e-serenity/serenity-ops/aws//modules/serenity-ses',
    registryUrl:
      'https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-ses',
    githubUrl:
      'https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/modules/serenity-ses',
    version: '0.1.5',
    isAvailable: true,
    category: 'secops',
    icon: 'Mail',
  },
  {
    id: 'serenity-iam',
    name: 'serenity-iam',
    title: 'Zero-Trust IAM Auditor',
    description:
      lang === 'fr'
        ? 'Audit en continu des privilèges IAM, détection des clés dormantes et nettoyage assisté par IA (module à venir).'
        : 'Continuous IAM privilege auditing, dormant access key detection and AI-assisted least-privilege cleanup (upcoming module).',
    registrySource: 'e-serenity/serenity-ops/aws//modules/serenity-iam',
    registryUrl:
      'https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest',
    githubUrl: 'https://github.com/e-serenity/terraform-aws-serenity-ops',
    version: 'roadmap',
    isAvailable: false,
    category: 'secops',
    icon: 'Key',
  },
  {
    id: 'serenity-finops',
    name: 'serenity-finops',
    title: 'FinOps & Cost Optimization',
    description:
      lang === 'fr'
        ? 'Suivi natif des coûts de la suite Serenity-Ops + extension AWS globale à venir (ressources orphelines, resizing).'
        : 'Native Serenity-Ops suite cost tracking + upcoming global AWS optimization module (orphan resources, right-sizing).',
    registrySource: 'e-serenity/serenity-ops/aws//modules/serenity-finops',
    registryUrl:
      'https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest',
    githubUrl: 'https://github.com/e-serenity/terraform-aws-serenity-ops',
    version: 'roadmap',
    isAvailable: false,
    category: 'finops',
    icon: 'DollarSign',
  },
];

export const MODULE_CATALOG: ModuleInfo[] = getModuleCatalog('fr');

export const getAgentsList = (lang: Language): AgentInfo[] => [
  {
    name: 'serenity-bot (Agent Central)',
    role:
      lang === 'fr'
        ? 'Bot de base (Standalone Slack ou couplé à Serenity-Ops) : Analyse d’alertes temps réel & Chatbot via ses accès AWS et ses intégrations activées en variables Terraform'
        : 'Base Bot (Standalone Slack or coupled with Serenity-Ops): Real-Time Alert Analysis & Chatbot via its AWS access and integrations enabled through Terraform variables',
    privilege: 'READ (AUTO) + WRITE ON APPROVAL',
    targetModule: 'serenity-bot',
    tools: [
      'AWS Observability Read-Only (CloudWatch, Logs, ECS, RDS, CloudTrail, DynamoDB/Lambda metadata — no app data)',
      'Intégrations Terraform (GitLab, GitHub, Datadog, Grafana, MCP...)',
      'Slack Socket Mode (#ops-alerts, #prod-incidents)',
      'Circuit HITL : Approbation Slack / Web → sts:AssumeRole scopé',
    ],
    writeScope:
      lang === 'fr'
        ? 'Écriture déverrouillée uniquement après clic [Approuver] sur Slack ou Web (confirmations.py)'
        : 'Write actions unlocked only after clicking [Approve] on Slack or Web (confirmations.py)',
    status: 'ACTIVE',
  },
  {
    name: 'serenity-agent-cw',
    role:
      lang === 'fr'
        ? 'Sous-Agent CloudWatch : Création et suppression d’alarmes tagguées ManagedBy=serenity-ops sous validation humaine'
        : 'CloudWatch Sub-Agent: Creates and deletes alarms tagged ManagedBy=serenity-ops under human approval',
    privilege: 'SCOPED WRITE (ON APPROVAL)',
    targetModule: 'serenity-cloudwatch',
    tools: [
      'cloudwatch:DescribeAlarms (List existing)',
      'cloudwatch:PutMetricAlarm (Add w/ Tag: ManagedBy=serenity-ops)',
      'cloudwatch:DeleteAlarms (Condition: ManagedBy=serenity-ops)',
    ],
    writeScope:
      lang === 'fr'
        ? 'Droit d’écriture très limité : uniquement les alarmes CloudWatch tagguées ManagedBy=serenity-ops'
        : 'Strictly limited write scope: only CloudWatch alarms tagged ManagedBy=serenity-ops',
    status: 'ACTIVE',
  },
  {
    name: 'serenity-agent-secops',
    role:
      lang === 'fr'
        ? 'Sous-Agent SecOps (CVE) : Reçoit les alertes CVE Slack déléguées par le bot, vérifie la CVE (OSV.dev + repos/contexte) et met à jour de façon autonome la table DynamoDB dédiée'
        : 'SecOps (CVE) Sub-Agent: Receives Slack CVE alerts delegated by the bot, verifies CVEs (OSV.dev + repos/context), and autonomously updates the dedicated CVE DynamoDB table',
    privilege: 'SCOPED WRITE (AUTONOMOUS)',
    targetModule: 'serenity-secops',
    tools: [
      'secops_verify_cve_osv (OSV.dev Read-Only)',
      'dynamodb:GetItem / Query / Scan (CVE table only)',
      'dynamodb:PutItem / UpdateItem (CVE & History snapshots)',
    ],
    writeScope:
      lang === 'fr'
        ? 'Écriture autonome strictement bornée à la table DynamoDB dédiée serenity-secops-cves (zéro accès infrastructure)'
        : 'Autonomous writes strictly bounded to the dedicated serenity-secops-cves DynamoDB table (zero infrastructure access)',
    status: 'ACTIVE',
  },
  {
    name: 'serenity-agent-ses',
    role:
      lang === 'fr'
        ? 'Sous-Agent SES : Gouvernance de délivrabilité, warm-up d’IP dédiées et gestion de la Suppression List SES sous validation humaine'
        : 'SES Sub-Agent: Deliverability governance, dedicated IP warm-up and SES Suppression List management under human approval',
    privilege: 'SCOPED WRITE (ON APPROVAL)',
    targetModule: 'serenity-ses',
    tools: [
      'sesv2:PutSuppressedDestination (ManagedBy=serenity-ops)',
      'sesv2:PutDedicatedIpWarmupAttributes',
      'DNS & Reputation Diagnostics (Read-Only)',
    ],
    writeScope:
      lang === 'fr'
        ? 'Droit d’écriture limité au périmètre SES (Suppression List & Pool d’IP dédiées gérées)'
        : 'Write scope strictly limited to SES (Suppression List & managed dedicated IP pool)',
    status: 'ACTIVE',
  },
];

export const AGENTS_LIST: AgentInfo[] = getAgentsList('fr');

export type AuthStatus = 'checking' | 'unauthenticated' | 'authenticated' | 'demo';

interface DemoContextType {
  isLiveMode: boolean;
  authStatus: AuthStatus;
  authConfig: AuthConfig | null;
  authError: string | null;
  currentUser: AuthUser | null;
  apiNotice: string | null;
  clearApiNotice: () => void;
  loginWithOidc: () => Promise<void>;
  logoutFromOidc: () => void;
  accountId: string;
  environment: string;
  region: string;
  hubTableName: string;
  refreshLiveState: () => Promise<void>;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (fr: string, en: string) => string;
  modules: ModuleInfo[];
  agents: AgentInfo[];
  installedModules: Set<string>;
  toggleModule: (moduleId: string) => void;
  resetDemo: () => void;
  retentionDays: RetentionDays;
  setRetentionDays: (days: RetentionDays) => void;
  sesSummary: SESStateSummary;
  emailEvents: EmailEvent[];
  cloudWatchAlarms: CloudWatchAlarm[];
  secopsCves: SecOpsCVE[];
  secopsHistory: SecOpsHistoryPoint[];
  incidents: IncidentReport[];
  chatMessages: BotChatMessage[];
  sendChatMessage: (text: string) => void;
  approveAction: (incidentId: string) => void;
  rejectAction: (incidentId: string) => void;
  applyEmailAction: (eventId: string) => void;
}

const DemoContext = createContext<DemoContextType | null>(null);

const DEFAULT_DEMO_MODULES = [
  'serenity-core',
  'serenity-bot',
  'serenity-cloudwatch',
  'serenity-secops',
  'serenity-ses',
];

export const DemoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'en';
    const saved = localStorage.getItem('serenity_lang');
    if (saved === 'en' || saved === 'fr') return saved;
    const browserLang = (navigator.languages?.[0] || navigator.language || '').toLowerCase();
    return browserLang.startsWith('fr') ? 'fr' : 'en';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('serenity_lang', lang);
    }
  };

  const t = (fr: string, en: string) => (language === 'fr' ? fr : en);

  const isStaticDemoHost = () => {
    if (typeof window === 'undefined') return true;
    if (import.meta.env.VITE_DEMO_MODE === 'true') return true;
    return window.location.hostname.includes('e-serenity.fr');
  };

  const [isLiveMode, setIsLiveMode] = useState<boolean>(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    isStaticDemoHost() ? 'demo' : 'checking'
  );
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const authSessionRef = useRef<StoredAuthSession | null>(null);
  const authConfigRef = useRef<AuthConfig | null>(null);

  const [accountId, setAccountId] = useState<string>('123456789012');
  const [environment, setEnvironment] = useState<string>('prod');
  const [region, setRegion] = useState<string>('eu-west-3');
  const [hubTableName, setHubTableName] = useState<string>('serenity-ops-hub');
  const [liveInstalledModules, setLiveInstalledModules] = useState<string[]>(['serenity-core']);
  const [liveSesSummary, setLiveSesSummary] = useState<SESStateSummary | null>(null);
  const [liveEmailEvents, setLiveEmailEvents] = useState<EmailEvent[]>([]);
  const [liveCwAlarms, setLiveCwAlarms] = useState<CloudWatchAlarm[]>([]);
  const [liveSecOpsCves, setLiveSecOpsCves] = useState<SecOpsCVE[]>([]);
  const [liveSecOpsHistory, setLiveSecOpsHistory] = useState<SecOpsHistoryPoint[]>([]);
  const [liveIncidents, setLiveIncidents] = useState<IncidentReport[]>([]);
  const [liveChatMessages, setLiveChatMessages] = useState<BotChatMessage[]>([]);

  const [demoInstalledModules, setDemoInstalledModules] = useState<Set<string>>(
    new Set(DEFAULT_DEMO_MODULES)
  );

  const [retentionDays, setRetentionDays] = useState<RetentionDays>(90);

  const clearApiNotice = useCallback(() => setApiNotice(null), []);

  const authorizedFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const cfg = authConfigRef.current;
      let session = authSessionRef.current;

      const buildHeaders = (tok?: string): Record<string, string> => {
        const merged: Record<string, string> = {
          Accept: 'application/json',
          ...((init.headers as Record<string, string>) || {}),
        };
        if (tok) {
          merged.Authorization = `Bearer ${tok}`;
        }
        return merged;
      };

      let res = await fetch(input, { ...init, headers: buildHeaders(session?.idToken) });

      if (res.status === 401 && cfg?.enabled) {
        if (session?.refreshToken) {
          const refreshed = await refreshOidcSession(cfg, session.refreshToken);
          if (refreshed) {
            authSessionRef.current = refreshed;
            setCurrentUser(refreshed.user);
            res = await fetch(input, { ...init, headers: buildHeaders(refreshed.idToken) });
          }
        }
        if (res.status === 401) {
          clearStoredSession();
          authSessionRef.current = null;
          setCurrentUser(null);
          setIsLiveMode(false);
          setAuthError('Session expired. Please sign in again.');
          setAuthStatus('unauthenticated');
        }
      } else if (res.status === 403) {
        try {
          const errBody = (await res.clone().json()) as { error?: string };
          if (errBody?.error) {
            setApiNotice(errBody.error);
          }
        } catch {
          setApiNotice('Insufficient permissions for this action.');
        }
      }

      return res;
    },
    []
  );

  const fetchLiveStateInternal = useCallback(async () => {
    try {
      const res = await authorizedFetch('/api/state');
      if (!res.ok) return false;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return false;
      const data = await res.json();
      if (data && data.mode === 'live') {
        setIsLiveMode(true);
        if (data.accountId) setAccountId(data.accountId);
        if (data.environment) setEnvironment(data.environment);
        if (data.region) setRegion(data.region);
        if (data.hubTableName) setHubTableName(data.hubTableName);
        if (data.retentionDays) setRetentionDays(data.retentionDays as RetentionDays);
        if (Array.isArray(data.installedModules)) {
          setLiveInstalledModules(data.installedModules);
        }
        if (data.sesSummary) setLiveSesSummary(data.sesSummary);
        if (Array.isArray(data.emailEvents)) setLiveEmailEvents(data.emailEvents);
        if (Array.isArray(data.cloudWatchAlarms)) setLiveCwAlarms(data.cloudWatchAlarms);
        if (Array.isArray(data.secopsCves)) setLiveSecOpsCves(data.secopsCves);
        if (Array.isArray(data.secopsHistory)) setLiveSecOpsHistory(data.secopsHistory);
        if (Array.isArray(data.incidents)) setLiveIncidents(data.incidents);
        if (Array.isArray(data.chatMessages)) setLiveChatMessages(data.chatMessages);
        if (data.currentUser) setCurrentUser(data.currentUser as AuthUser);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [authorizedFetch]);

  const refreshLiveState = useCallback(async () => {
    if (isStaticDemoHost()) return;
    await fetchLiveStateInternal();
  }, [fetchLiveStateInternal]);

  const loginWithOidc = useCallback(async () => {
    const cfg = authConfigRef.current;
    if (!cfg || !cfg.enabled) return;
    setAuthError(null);
    await startOidcLogin(cfg);
  }, []);

  const logoutFromOidc = useCallback(() => {
    const cfg = authConfigRef.current;
    const idToken = authSessionRef.current?.idToken;
    clearStoredSession();
    authSessionRef.current = null;
    setCurrentUser(null);
    setIsLiveMode(false);
    setAuthError(null);
    setAuthStatus('unauthenticated');

    if (cfg?.enabled) {
      const logoutUrl = buildLogoutUrl(cfg, idToken);
      if (logoutUrl) {
        window.location.assign(logoutUrl);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      if (isStaticDemoHost()) {
        if (!cancelled) setAuthStatus('demo');
        return;
      }

      try {
        const cfgRes = await fetch('/api/auth/config', { headers: { Accept: 'application/json' } });
        const contentType = cfgRes.headers.get('content-type') || '';
        if (!cfgRes.ok || !contentType.includes('application/json')) {
          if (!cancelled) setAuthStatus('demo');
          return;
        }

        const cfg = (await cfgRes.json()) as AuthConfig;
        if (cancelled) return;

        authConfigRef.current = cfg;
        setAuthConfig(cfg);

        if (!cfg.enabled) {
          const ok = await fetchLiveStateInternal();
          if (!cancelled) setAuthStatus(ok ? 'authenticated' : 'demo');
          return;
        }

        const params = new URLSearchParams(window.location.search);
        const oauthError = params.get('error');
        const oauthCode = params.get('code');
        const oauthState = params.get('state');

        if (oauthError) {
          const desc = params.get('error_description') || oauthError;
          window.history.replaceState({}, document.title, window.location.pathname);
          if (!cancelled) {
            setAuthError(desc);
            setAuthStatus('unauthenticated');
          }
          return;
        }

        if (oauthCode && oauthState) {
          try {
            const session = await exchangeAuthorizationCode(cfg, oauthCode, oauthState);
            window.history.replaceState({}, document.title, window.location.pathname);
            if (cancelled) return;
            authSessionRef.current = session;
            setCurrentUser(session.user);
            const ok = await fetchLiveStateInternal();
            if (!cancelled) {
              setAuthStatus(ok ? 'authenticated' : 'unauthenticated');
            }
          } catch (err) {
            window.history.replaceState({}, document.title, window.location.pathname);
            if (!cancelled) {
              setAuthError(err instanceof Error ? err.message : 'OIDC sign-in failed.');
              setAuthStatus('unauthenticated');
            }
          }
          return;
        }

        const stored = loadStoredSession();
        if (isSessionValid(stored) && stored) {
          authSessionRef.current = stored;
          setCurrentUser(stored.user);
          const ok = await fetchLiveStateInternal();
          if (!cancelled) {
            setAuthStatus(ok ? 'authenticated' : 'unauthenticated');
          }
          return;
        }

        if (stored?.refreshToken) {
          const refreshed = await refreshOidcSession(cfg, stored.refreshToken);
          if (refreshed && !cancelled) {
            authSessionRef.current = refreshed;
            setCurrentUser(refreshed.user);
            const ok = await fetchLiveStateInternal();
            if (!cancelled) {
              setAuthStatus(ok ? 'authenticated' : 'unauthenticated');
            }
            return;
          }
          clearStoredSession();
        }

        if (!cancelled) {
          setAuthStatus('unauthenticated');
        }
      } catch {
        if (!cancelled) setAuthStatus('demo');
      }
    };

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [fetchLiveStateInternal]);

  const installedModules = isLiveMode
    ? new Set(liveInstalledModules)
    : demoInstalledModules;

  const [emailActionStatuses, setEmailActionStatuses] = useState<Record<string, 'PENDING' | 'APPLIED' | 'REJECTED'>>({
    'evt-01': 'PENDING',
    'evt-02': 'APPLIED',
    'evt-03': 'APPLIED',
  });

  const [incidentStatuses, setIncidentStatuses] = useState<Record<string, 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'>>({
    'inc-2026-10-27-01': 'PENDING_APPROVAL',
    'inc-2026-10-27-02': 'APPROVED',
  });

  const [customIncidents, setCustomIncidents] = useState<IncidentReport[]>([]);

  const sesSummary: SESStateSummary = {
    dmarc: 'valid',
    spf: 'valid',
    dkim: 'valid',
    bounceRate: 0.35,
    complaintRate: 0.01,
    dedicatedIps: [
      {
        ip: '51.254.10.42',
        warmup: 92,
        status: t('Actif (Warm-up Palier 3)', 'Active (Tier 3 Warm-up)'),
      },
      {
        ip: '51.254.10.43',
        warmup: 88,
        status: t('Actif (Warm-up Palier 2)', 'Active (Tier 2 Warm-up)'),
      },
    ],
  };

  const emailEvents: EmailEvent[] = [
    {
      id: 'evt-01',
      timestamp: '2026-10-27 10:42:15',
      type: 'HardBounce',
      recipient: 'bad-syntax@invalid-domain-demo.org',
      smtpCode: '550 5.1.1 User unknown',
      reason: t(
        'Boîte aux lettres inexistante sur le serveur de destination.',
        'Recipient mailbox does not exist on the destination server.'
      ),
      suggestedAction: t(
        'Ajouter à la SES Account Suppression List',
        'Add to SES Account Suppression List'
      ),
      actionStatus: emailActionStatuses['evt-01'] || 'PENDING',
    },
    {
      id: 'evt-02',
      timestamp: '2026-10-27 09:18:02',
      type: 'Complaint',
      recipient: 'user.spam@external-corp.fr',
      smtpCode: 'Feedback Loop (Spam report)',
      reason: t(
        'Signalement spam reçu via la Feedback Loop du FAI.',
        'Spam complaint received via ISP Feedback Loop.'
      ),
      suggestedAction: t(
        'Désinscrire et bloquer les futures expéditions',
        'Unsubscribe and block future deliveries'
      ),
      actionStatus: emailActionStatuses['evt-02'] || 'APPLIED',
    },
    {
      id: 'evt-03',
      timestamp: '2026-10-27 08:05:44',
      type: 'SoftBounce',
      recipient: 'admin@busy-company.com',
      smtpCode: '452 4.2.2 Mailbox full',
      reason: t(
        'Boîte pleine temporaire — réessai automatique sous 2h.',
        'Temporary full mailbox — automatic retry scheduled in 2h.'
      ),
      suggestedAction: t(
        'Aucune action requise (re-tentative)',
        'No action required (auto-retry)'
      ),
      actionStatus: emailActionStatuses['evt-03'] || 'APPLIED',
    },
  ];

  const cloudWatchAlarms: CloudWatchAlarm[] = [
    {
      name: 'prod-api-5xx-errors-spike',
      state: 'ALARM',
      metric: 'HTTPCode_Target_5XX_Count',
      namespace: 'AWS/ApplicationELB',
      threshold: t('> 10 requêtes / min', '> 10 requests / min'),
      updatedAt: t('Il y a 14 min', '14 min ago'),
    },
    {
      name: 'ecs-auth-service-cpu-high',
      state: 'OK',
      metric: 'CPUUtilization',
      namespace: 'AWS/ECS',
      threshold: '> 85%',
      updatedAt: t('Il y a 1h', '1h ago'),
    },
    {
      name: 'ses-daily-bounce-rate-exceeded',
      state: 'OK',
      metric: 'Reputation.BounceRate',
      namespace: 'AWS/SES',
      threshold: '> 5.0%',
      updatedAt: t('Il y a 3h', '3h ago'),
    },
  ];

  const baseIncidents: IncidentReport[] = [
    {
      id: 'inc-2026-10-27-01',
      timestamp: t('Aujourd’hui à 11:25:30', 'Today at 11:25:30'),
      kind: 'ALERT',
      source: 'CloudWatch EventBridge',
      trigger: 'prod-api-5xx-errors-spike',
      severity: 'HIGH',
      mcpTraces: [
        'CloudWatch Logs : "Connection timed out to auth-redis-cluster:6379"',
        t(
          'GitLab MR #108 "Bump redis connection pool timeout" fusionnée 12 min avant l’alarme',
          'GitLab MR #108 "Bump redis connection pool timeout" merged 12 min before alarm'
        ),
        t(
          'CloudTrail : UpdateService sur ecs-prod-auth-service par CI/CD',
          'CloudTrail : UpdateService on ecs-prod-auth-service by CI/CD'
        ),
      ],
      rca: t(
        'Augmentation soudaine des 504 Gateway Timeouts provoquée par un épuisement des sockets du pool Redis suite au commit 8f9b1.',
        'Sudden spike in 504 Gateway Timeouts caused by Redis connection pool socket exhaustion following commit 8f9b1.'
      ),
      proposedAction: {
        agent: 'serenity-agent-cw',
        action: t(
          'Créer une alarme CloudWatch préventive sur les connexions Redis + tag de suivi',
          'Create preventive CloudWatch alarm on Redis connections + tracking tag'
        ),
        target: 'AWS/ElastiCache :: CurrConnections > 800',
        status: incidentStatuses['inc-2026-10-27-01'] || 'PENDING_APPROVAL',
        details: t(
          'serenity-agent-cw propose d’invoquer PutMetricAlarm pour anticiper la saturation future.',
          'serenity-agent-cw proposes invoking PutMetricAlarm to anticipate future saturation.'
        ),
      },
    },
    {
      id: 'req-2026-10-27-02',
      timestamp: t('Aujourd’hui à 10:48:12', 'Today at 10:48:12'),
      kind: 'USER_REQUEST',
      source: 'Slack (@Serenity-Ops)',
      requester: '@alex.devops',
      trigger: t(
        'Demande : "Vérifie pourquoi le domaine invalid-domain-demo.org génère des HardBounces ce matin"',
        'Request: "Check why invalid-domain-demo.org is generating HardBounces this morning"'
      ),
      severity: 'MEDIUM',
      mcpTraces: [
        'DynamoDB Hub : Query PK=MOD#serenity-ses SK=EVENT#2026-10-27*',
        'SES v2 API : GetSuppressedDestination (not yet suppressed)',
      ],
      rca: t(
        '1 HardBounce détecté (550 5.1.1 User unknown) à 10:42. Le domaine possède un enregistrement MX valide mais l’utilisateur cible est inexistant.',
        '1 HardBounce detected (550 5.1.1 User unknown) at 10:42. Domain has valid MX record but target mailbox does not exist.'
      ),
      proposedAction: {
        agent: 'serenity-agent-ses',
        action: t(
          'Inscrire bad-syntax@invalid-domain-demo.org dans la SES Suppression List',
          'Add bad-syntax@invalid-domain-demo.org to SES Suppression List'
        ),
        target: 'SES Account Suppression List (BOUNCE)',
        status: incidentStatuses['inc-2026-10-27-02'] || 'APPROVED',
        details: t(
          'Exécuté après validation Slack de @alex.devops.',
          'Executed following Slack approval by @alex.devops.'
        ),
      },
    },
    {
      id: 'req-2026-10-27-03',
      timestamp: t('Aujourd’hui à 09:30:05', 'Today at 09:30:05'),
      kind: 'USER_REQUEST',
      source: 'Web Console',
      requester: 'admin@e-serenity.fr',
      trigger: t(
        'Demande : "Quel est l’état des déploiements GitLab et de la consommation CPU sur ecs-auth-service ?"',
        'Request: "What is the status of recent GitLab deployments and CPU usage on ecs-auth-service?"'
      ),
      severity: 'INFO',
      mcpTraces: [
        'GitLab Tool : gitlab_list_merge_requests (state=merged, last 24h)',
        'CloudWatch Metrics : GetMetricData AWS/ECS CPUUtilization (avg 41%)',
      ],
      rca: t(
        'Aucune anomalie CPU sur ecs-auth-service (moyenne 41%, pic 58%). 2 Merge Requests fusionnées ce matin sans alerte associée.',
        'No CPU anomaly on ecs-auth-service (avg 41%, peak 58%). 2 Merge Requests merged this morning with no associated alarm.'
      ),
    },
  ];

  const incidents: IncidentReport[] = [...customIncidents, ...baseIncidents];

  const [customChatMessages, setCustomChatMessages] = useState<BotChatMessage[]>([]);

  const defaultChatMessages: BotChatMessage[] = [
    {
      id: 'msg-1',
      sender: 'user',
      author: 'You',
      channel: 'Web Console',
      timestamp: '10:48',
      text: t(
        'Peux-tu analyser l’alerte 5XX sur prod-api et vérifier le dernier déploiement ?',
        'Can you analyze the 5XX alert on prod-api and check the latest deployment?'
      ),
    },
    {
      id: 'msg-2',
      sender: 'bot',
      author: 'Serenity-Ops',
      channel: 'Web Console',
      timestamp: '10:49',
      text: t(
        'J’ai corrélé les logs CloudWatch et l’historique GitLab : l’alarme `prod-api-5xx-errors-spike` coïncide avec la MR #108 (`commit 8f9b1`) qui a modifié le timeout Redis. Une action préventive CloudWatch est prête dans votre file d’approbation.',
        'I correlated CloudWatch Logs with GitLab history: alarm `prod-api-5xx-errors-spike` matches MR #108 (`commit 8f9b1`) which modified the Redis timeout. A preventive CloudWatch action is ready in your approval queue.'
      ),
      toolsUsed: ['AWS ReadOnly', 'CloudWatch Logs', 'GitLab MR #108'],
    },
  ];

  const chatMessages: BotChatMessage[] = [...defaultChatMessages, ...customChatMessages];

  const demoSecOpsCves: SecOpsCVE[] = [
    {
      id: 'app-checkout#CVE-2026-4102',
      cveId: 'CVE-2026-4102',
      service: 'App Checkout',
      serviceType: 'app',
      severity: 'CRITICAL',
      status: 'IN_PROGRESS',
      feasible: true,
      feasibilityReason: t(
        'Correctif disponible en v4.21.2 sans breaking change dans package.json.',
        'Drop-in patch available in v4.21.2 with no breaking changes in package.json.'
      ),
      packageName: 'express-jwt',
      installedVersion: '4.18.0',
      fixedVersion: '4.21.2',
      ticketUrls: [
        'https://jira.example.com/browse/SEC-104',
        'https://github.com/e-serenity/checkout-app/pull/219',
      ],
      source: 'slack',
      verificationSummary: t(
        'Vérifiée via OSV.dev (CVSS 9.4) et confirmée dans package-lock.json du dépôt checkout-app. PR de montée de version ouverte.',
        'Verified via OSV.dev (CVSS 9.4) and confirmed in checkout-app package-lock.json. Upgrade PR is open.'
      ),
      firstSeen: '2026-12-18T09:12:00',
      updatedAt: '2026-12-22T09:40:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'app-checkout#CVE-2026-3891',
      cveId: 'CVE-2026-3891',
      service: 'App Checkout',
      serviceType: 'app',
      severity: 'HIGH',
      status: 'OPEN',
      feasible: true,
      feasibilityReason: t(
        'Bump mineur axios 1.6.7 -> 1.7.9 validé.',
        'Minor bump axios 1.6.7 -> 1.7.9 validated.'
      ),
      packageName: 'axios',
      installedVersion: '1.6.7',
      fixedVersion: '1.7.9',
      ticketUrls: ['https://jira.example.com/browse/SEC-109'],
      source: 'slack',
      verificationSummary: t(
        'SSRF sur redirection HTTP confirmé par OSV.dev. Dépendance directe présente dans App Checkout.',
        'HTTP redirect SSRF confirmed via OSV.dev. Direct dependency present in App Checkout.'
      ),
      firstSeen: '2026-12-20T14:22:00',
      updatedAt: '2026-12-21T18:10:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'app-checkout#CVE-2026-2990',
      cveId: 'CVE-2026-2990',
      service: 'App Checkout',
      serviceType: 'app',
      severity: 'MEDIUM',
      status: 'MITIGATED',
      feasible: false,
      feasibilityReason: t(
        'Aucun correctif upstream publié pour le SDK paiement legacy (WAF rule appliquée).',
        'No upstream fix released yet for legacy payment SDK (WAF rule applied).'
      ),
      packageName: 'legacy-psp-sdk',
      installedVersion: '2.1.4',
      fixedVersion: '',
      ticketUrls: ['https://jira.example.com/browse/SEC-98'],
      source: 'slack',
      verificationSummary: t(
        'Confirmée sur OSV.dev sans version corrigée disponible. Mitigée en bordure par règle WAF.',
        'Confirmed on OSV.dev with no fixed version available. Mitigated at edge via WAF rule.'
      ),
      negativeFindings: [
        t(
          'Aucune version corrigée publiée par l’éditeur à date.',
          'No patched upstream release published by vendor yet.'
        ),
      ],
      firstSeen: '2026-12-12T11:05:00',
      updatedAt: '2026-12-20T16:30:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'infra-ecs-prod#CVE-2026-4410',
      cveId: 'CVE-2026-4410',
      service: 'Infra ECS Prod',
      serviceType: 'infra',
      severity: 'CRITICAL',
      status: 'OPEN',
      feasible: false,
      feasibilityReason: t(
        'Requiert reconstruction AMI Bottlerocket / image de base OpenSSL 3.2 (fenêtre de maintenance requise).',
        'Requires Bottlerocket AMI / OpenSSL 3.2 base image rebuild (scheduled maintenance window required).'
      ),
      packageName: 'openssl',
      installedVersion: '3.0.13',
      fixedVersion: '3.0.16',
      ticketUrls: ['https://jira.example.com/browse/INFRA-312'],
      source: 'slack',
      verificationSummary: t(
        'Détectée par Trivy sur les tâches ECS Graviton (debian:bookworm-slim). Fix disponible mais bloqué jusqu’à la fenêtre infra.',
        'Detected by Trivy on ECS Graviton tasks (debian:bookworm-slim). Fix exists but blocked until next infra maintenance window.'
      ),
      firstSeen: '2026-12-21T08:15:00',
      updatedAt: '2026-12-22T08:20:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'infra-ecs-prod#CVE-2026-3702',
      cveId: 'CVE-2026-3702',
      service: 'Infra ECS Prod',
      serviceType: 'infra',
      severity: 'HIGH',
      status: 'OPEN',
      feasible: true,
      feasibilityReason: t(
        'Mise à jour directe de l’image fluent-bit sidecar vers 3.2.4.',
        'Direct sidecar image upgrade of fluent-bit to 3.2.4.'
      ),
      packageName: 'fluent-bit',
      installedVersion: '3.1.8',
      fixedVersion: '3.2.4',
      ticketUrls: ['https://gitlab.example.com/infra/ecs-platform/-/issues/84'],
      source: 'slack',
      verificationSummary: t(
        'Confirmée sur OSV.dev et dans la task definition ECS active.',
        'Confirmed via OSV.dev and active ECS task definition.'
      ),
      firstSeen: '2026-12-19T13:00:00',
      updatedAt: '2026-12-21T10:15:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'infra-ecs-prod#CVE-2026-1955',
      cveId: 'CVE-2026-1955',
      service: 'Infra ECS Prod',
      serviceType: 'infra',
      severity: 'LOW',
      status: 'OPEN',
      feasible: true,
      feasibilityReason: t(
        'Sera embarquée au prochain rebuild hebdomadaire d’image.',
        'Will be picked up on next weekly base image rebuild.'
      ),
      packageName: 'curl',
      installedVersion: '8.5.0',
      fixedVersion: '8.11.1',
      ticketUrls: [],
      source: 'slack',
      verificationSummary: t(
        'Faible impact en conteneur privé sans exposition directe.',
        'Low impact inside private ECS task with no inbound exposure.'
      ),
      firstSeen: '2026-12-15T07:45:00',
      updatedAt: '2026-12-19T09:00:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'app-billing-api#CVE-2026-4018',
      cveId: 'CVE-2026-4018',
      service: 'App Billing API',
      serviceType: 'app',
      severity: 'HIGH',
      status: 'IN_PROGRESS',
      feasible: true,
      feasibilityReason: t(
        'Correctif cryptography 44.0.1 disponible sur PyPI.',
        'Patched cryptography 44.0.1 available on PyPI.'
      ),
      packageName: 'cryptography',
      installedVersion: '42.0.5',
      fixedVersion: '44.0.1',
      ticketUrls: ['https://jira.example.com/browse/SEC-112'],
      source: 'slack',
      verificationSummary: t(
        'Présence confirmée dans pyproject.toml et uv.lock de billing-api.',
        'Confirmed in billing-api pyproject.toml and uv.lock.'
      ),
      firstSeen: '2026-12-20T10:00:00',
      updatedAt: '2026-12-22T07:50:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'app-billing-api#CVE-2026-2204',
      cveId: 'CVE-2026-2204',
      service: 'App Billing API',
      serviceType: 'app',
      severity: 'MEDIUM',
      status: 'OPEN',
      feasible: false,
      feasibilityReason: t(
        'Dépendance transitive bloquée par la version majeure Pydantic v1 du module legacy.',
        'Transitive dependency pinned by legacy Pydantic v1 major version.'
      ),
      packageName: 'starlette',
      installedVersion: '0.36.3',
      fixedVersion: '0.41.0',
      ticketUrls: [],
      source: 'slack',
      verificationSummary: t(
        'Confirmée via OSV.dev ; migration majeure nécessaire avant mise à jour.',
        'Confirmed via OSV.dev; major migration required before upgrade.'
      ),
      firstSeen: '2026-12-16T15:30:00',
      updatedAt: '2026-12-20T11:12:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'app-billing-api#CVE-2026-1820',
      cveId: 'CVE-2026-1820',
      service: 'App Billing API',
      serviceType: 'app',
      severity: 'HIGH',
      status: 'CLOSED',
      feasible: true,
      feasibilityReason: t(
        'Corrigée et déployée en production (urllib3 2.3.0).',
        'Patched and deployed to production (urllib3 2.3.0).'
      ),
      packageName: 'urllib3',
      installedVersion: '2.2.1',
      fixedVersion: '2.3.0',
      ticketUrls: ['https://jira.example.com/browse/SEC-91'],
      source: 'slack',
      verificationSummary: t(
        'Clôturée automatiquement après confirmation du nouveau scan Trivy sur le déploiement prod.',
        'Closed after confirming clean Trivy scan on production deployment.'
      ),
      firstSeen: '2026-12-10T09:00:00',
      updatedAt: '2026-12-21T16:40:00',
      closedAt: '2026-12-21T16:40:00',
      updatedBy: 'serenity-agent-secops',
    },
    {
      id: 'platform-auth-gateway#CVE-2026-3310',
      cveId: 'CVE-2026-3310',
      service: 'Platform Auth Gateway',
      serviceType: 'platform',
      severity: 'MEDIUM',
      status: 'NOT_APPLICABLE',
      feasible: false,
      feasibilityReason: t(
        'Module HTTP/3 vulnérable désactivé sur notre configuration Envoy.',
        'Vulnerable HTTP/3 module is disabled in our Envoy configuration.'
      ),
      packageName: 'envoy',
      installedVersion: '1.31.2',
      fixedVersion: '1.32.1',
      ticketUrls: ['https://jira.example.com/browse/SEC-103'],
      source: 'slack',
      verificationSummary: t(
        'Vérification du dépôt auth-gateway : listener QUIC/HTTP3 absent, vulnérabilité non exploitable.',
        'Inspected auth-gateway repository: QUIC/HTTP3 listener is absent, vulnerability not exploitable.'
      ),
      firstSeen: '2026-12-18T11:20:00',
      updatedAt: '2026-12-19T14:05:00',
      updatedBy: 'serenity-agent-secops',
    },
  ];

  const demoSecOpsHistory: SecOpsHistoryPoint[] = [
    { date: '2026-12-09', total: 11, new: 2, closed: 1 },
    { date: '2026-12-10', total: 12, new: 2, closed: 1 },
    { date: '2026-12-11', total: 11, new: 0, closed: 1 },
    { date: '2026-12-12', total: 13, new: 3, closed: 1 },
    { date: '2026-12-13', total: 12, new: 0, closed: 1 },
    { date: '2026-12-14', total: 11, new: 1, closed: 2 },
    { date: '2026-12-15', total: 12, new: 2, closed: 1 },
    { date: '2026-12-16', total: 13, new: 2, closed: 1 },
    { date: '2026-12-17', total: 11, new: 0, closed: 2 },
    { date: '2026-12-18', total: 12, new: 2, closed: 1 },
    { date: '2026-12-19', total: 10, new: 1, closed: 3 },
    { date: '2026-12-20', total: 11, new: 2, closed: 1 },
    { date: '2026-12-21', total: 9, new: 1, closed: 3 },
    { date: '2026-12-22', total: 8, new: 1, closed: 2 },
  ];

  const sendChatMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 5);
    const userMsg: BotChatMessage = {
      id: `msg-u-${Date.now()}`,
      sender: 'user',
      author: isLiveMode
        ? currentUser?.identity
          ? `${currentUser.identity} (Web Console)`
          : 'Operator (Web Console)'
        : 'You (Web Console)',
      channel: 'Web Console',
      timestamp: timeStr,
      text: trimmed,
    };

    if (isLiveMode) {
      authorizedFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      })
        .then((res) => {
          if (res.ok) {
            const ackMsg: BotChatMessage = {
              id: `msg-b-${Date.now() + 1}`,
              sender: 'bot',
              author: 'Serenity-Ops Hub',
              channel: 'Web Console',
              timestamp: timeStr,
              text: t(
                'Message enregistré dans DynamoDB (SERENITY#CHAT). Pour les investigations temps réel interactives, utilisez @Serenity-Ops dans Slack.',
                'Message saved to DynamoDB (SERENITY#CHAT). For real-time interactive investigations, mention @Serenity-Ops in Slack.'
              ),
              toolsUsed: ['DynamoDB Hub'],
            };
            setCustomChatMessages((prev) => [...prev, userMsg, ackMsg]);
          }
        })
        .catch(() => {});
      return;
    }

    const lower = trimmed.toLowerCase();
    let replyText = '';
    let tools: string[] = ['serenity-bot (ReadOnly)', 'DynamoDB Hub'];

    if (lower.includes('ses') || lower.includes('bounce') || lower.includes('mail') || lower.includes('ip')) {
      tools = ['serenity-bot (ReadOnly)', 'serenity-agent-ses', 'SES v2 Metrics'];
      replyText = t(
        `Analyse SES terminée : taux de bounce actuel à ${sesSummary.bounceRate}% (< 5% seuil AWS). Les 2 IPs dédiées sont en warm-up actif (92% et 88%). 1 HardBounce est en attente de mise en liste de suppression.`,
        `SES analysis complete: current bounce rate is ${sesSummary.bounceRate}% (< 5% AWS threshold). Both dedicated IPs are actively warming up (92% and 88%). 1 HardBounce is awaiting suppression list approval.`
      );
    } else if (lower.includes('5xx') || lower.includes('alarm') || lower.includes('cloudwatch') || lower.includes('redis')) {
      tools = ['serenity-bot (ReadOnly)', 'CloudWatch Logs', 'GitLab Commits'];
      replyText = t(
        `Enquête CloudWatch + GitLab : l'alarme \`prod-api-5xx-errors-spike\` provient d'une saturation du pool Redis (MR #108). Vous pouvez approuver la création de l'alarme ElastiCache directement dans la file Human-in-the-Loop ci-contre.`,
        `CloudWatch + GitLab investigation: alarm \`prod-api-5xx-errors-spike\` stems from Redis pool saturation (MR #108). You can approve the ElastiCache alarm creation directly in the Human-in-the-Loop queue next to this chat.`
      );
    } else if (lower.includes('cost') || lower.includes('finops') || lower.includes('coût') || lower.includes('budget')) {
      tools = ['Cost Explorer ReadOnly', 'DynamoDB Hub'];
      replyText = t(
        `Le coût MTD de la suite Serenity-Ops est de $14.82 (moyenne de $0.48/jour sur les 6 derniers jours). Aucune dérive budgétaire détectée.`,
        `Serenity-Ops suite MTD cost is $14.82 ($0.48/day average over the last 6 days). No budget drift detected.`
      );
    } else {
      replyText = t(
        `Requête exécutée en lecture seule via \`serenity-bot\` (${Array.from(installedModules).length} modules actifs dans \`serenity-ops-hub\`). Votre demande a été enregistrée dans le journal d'audit avec une rétention TTL de ${retentionDays} jours.`,
        `Read-only query executed via \`serenity-bot\` (${Array.from(installedModules).length} active modules in \`serenity-ops-hub\`). Your request has been logged in the audit trail with a ${retentionDays}-day TTL retention.`
      );
    }

    const botMsg: BotChatMessage = {
      id: `msg-b-${Date.now() + 1}`,
      sender: 'bot',
      author: 'Serenity-Ops',
      channel: 'Web Console',
      timestamp: timeStr,
      text: replyText,
      toolsUsed: tools,
    };

    setCustomChatMessages((prev) => [...prev, userMsg, botMsg]);

    const newRequestReport: IncidentReport = {
      id: `req-${Date.now().toString().slice(-6)}`,
      timestamp: t(`À l'instant (${timeStr})`, `Just now (${timeStr})`),
      kind: 'USER_REQUEST',
      source: 'Web Console',
      requester: 'You (Web Console)',
      trigger: trimmed,
      severity: 'INFO',
      mcpTraces: tools.map((tool) => `MCP Tool Invoke : ${tool}`),
      rca: replyText,
    };

    setCustomIncidents((prev) => [newRequestReport, ...prev]);
  };

  const toggleModule = (moduleId: string) => {
    if (isLiveMode) {
      setIsLiveMode(false);
    }
    setDemoInstalledModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  };

  const approveAction = (incidentId: string) => {
    setIncidentStatuses((prev) => ({
      ...prev,
      [incidentId]: 'APPROVED',
    }));
    const applyApproved = (list: IncidentReport[]) =>
      list.map((inc) =>
        inc.id === incidentId && inc.proposedAction
          ? {
              ...inc,
              proposedAction: {
                ...inc.proposedAction,
                status: 'APPROVED' as const,
              },
            }
          : inc
      );
    setCustomIncidents(applyApproved);
    setLiveIncidents(applyApproved);

    if (isLiveMode) {
      authorizedFetch('/api/actions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ incidentId }),
      })
        .then(() => refreshLiveState())
        .catch(() => {});
    }
  };

  const rejectAction = (incidentId: string) => {
    setIncidentStatuses((prev) => ({
      ...prev,
      [incidentId]: 'REJECTED',
    }));
    const applyRejected = (list: IncidentReport[]) =>
      list.map((inc) =>
        inc.id === incidentId && inc.proposedAction
          ? {
              ...inc,
              proposedAction: {
                ...inc.proposedAction,
                status: 'REJECTED' as const,
              },
            }
          : inc
      );
    setCustomIncidents(applyRejected);
    setLiveIncidents(applyRejected);

    if (isLiveMode) {
      authorizedFetch('/api/actions/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ incidentId }),
      })
        .then(() => refreshLiveState())
        .catch(() => {});
    }
  };

  const applyEmailAction = (eventId: string) => {
    setEmailActionStatuses((prev) => ({
      ...prev,
      [eventId]: 'APPLIED',
    }));
    setLiveEmailEvents((prev) =>
      prev.map((evt) => (evt.id === eventId ? { ...evt, actionStatus: 'APPLIED' } : evt))
    );

    if (isLiveMode) {
      authorizedFetch('/api/actions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId }),
      })
        .then(() => refreshLiveState())
        .catch(() => {});
    }
  };

  const resetDemo = () => {
    setIsLiveMode(false);
    setDemoInstalledModules(new Set(DEFAULT_DEMO_MODULES));
    setEmailActionStatuses({
      'evt-01': 'PENDING',
      'evt-02': 'APPLIED',
      'evt-03': 'APPLIED',
    });
    setIncidentStatuses({
      'inc-2026-10-27-01': 'PENDING_APPROVAL',
      'inc-2026-10-27-02': 'APPROVED',
    });
    setCustomIncidents([]);
    setCustomChatMessages([]);
    setRetentionDays(90);
  };

  return (
    <DemoContext.Provider
      value={{
        isLiveMode,
        authStatus,
        authConfig,
        authError,
        currentUser,
        apiNotice,
        clearApiNotice,
        loginWithOidc,
        logoutFromOidc,
        accountId: isLiveMode ? accountId : '123456789012',
        environment: isLiveMode ? environment : 'demo',
        region,
        hubTableName,
        refreshLiveState,
        language,
        setLanguage,
        t,
        modules: getModuleCatalog(language),
        agents: getAgentsList(language),
        installedModules,
        toggleModule,
        resetDemo,
        retentionDays,
        setRetentionDays,
        sesSummary: isLiveMode && liveSesSummary ? liveSesSummary : sesSummary,
        emailEvents: isLiveMode ? liveEmailEvents : emailEvents,
        cloudWatchAlarms: isLiveMode ? liveCwAlarms : cloudWatchAlarms,
        secopsCves: isLiveMode ? liveSecOpsCves : demoSecOpsCves,
        secopsHistory: isLiveMode ? liveSecOpsHistory : demoSecOpsHistory,
        incidents: isLiveMode ? [...customIncidents, ...liveIncidents] : incidents,
        chatMessages: isLiveMode ? [...liveChatMessages, ...customChatMessages] : chatMessages,
        sendChatMessage,
        approveAction,
        rejectAction,
        applyEmailAction,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
};

export const useDemo = () => {
  const context = useContext(DemoContext);
  if (!context) {
    throw new Error('useDemo must be used within a DemoProvider');
  }
  return context;
};
