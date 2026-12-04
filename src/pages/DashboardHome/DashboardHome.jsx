import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { backendApi } from '../../services/backendApi';
import { useRemote } from '../../hooks/useRemote';
import { rows } from '../../utils/pagination';
import { assignmentDeadline, legacyDeadlineParts, personalStatusLabels } from '../../utils/assignmentForm';
import Button from '../../components/Button/Button';
import ButtonLink from '../../components/Button/ButtonLink';
import DeckCard from '../../components/DeckCard/DeckCard';
import Skeleton from '../../components/Skeleton/Skeleton';
import TodayScheduleModal from '../../components/Classroom/TodayScheduleModal';
import styles from './DashboardHome.module.css';

const loadHome = async () => ({ summary: await backendApi.home() });
const loadGroups = () => backendApi.groups.list();
const onlineSnapshot = () => navigator.onLine;
const subscribeOnline = (notify) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};
const errorCopy = 'دریافت اطلاعات انجام نشد. دوباره تلاش کنید.';

export default function DashboardHome() {
  const location = useLocation();
  const [params] = useSearchParams();
  const { data, loading, error, refresh } = useRemote(loadHome);
  const groupsRemote = useRemote(loadGroups);
  const online = useSyncExternalStore(subscribeOnline, onlineSnapshot);
  const [refreshingFrom, setRefreshingFrom] = useState(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const [pointerSeen, setPointerSeen] = useState(() => localStorage.getItem('kooleh:onboarding:create-fab') === '1');
  const refreshHome = () => { setRefreshingFrom(data); refresh(); };
  useEffect(() => {
    const changed = () => { setRefreshingFrom(data); refresh(); };
    window.addEventListener('assignments:changed', changed);
    return () => window.removeEventListener('assignments:changed', changed);
  }, [data, refresh]);
  if (params.get('view') === 'discover' || params.get('search') || params.get('category')) {
    const next = new URLSearchParams(params); next.delete('view');
    if (params.get('view') === 'discover') next.set('visibility', 'public');
    return <Navigate to={`/decks?${next}`} replace />;
  }
  if (error?.status === 401 || groupsRemote.error?.status === 401) return <Navigate to="/login" replace />;
  const home = data?.summary;
  const groups = rows(groupsRemote.data).filter((item) => item.is_member);
  const refreshing = Boolean(data && data === refreshingFrom && !error);
  const denied = error?.status === 403;
  const create = { to: '/deck/new', state: { backgroundLocation: location } };
  const dismissPointer = () => { localStorage.setItem('kooleh:onboarding:create-fab', '1'); setPointerSeen(true); };
  const retryAll = () => { refreshHome(); groupsRemote.refresh(); };
  return <div className={styles.container} dir="rtl">
    {!online && <div className={styles.offline}><span role="status">اتصال قطع است</span><Button variant="outline" size="sm" fullWidth={false} onClick={retryAll}>تلاش دوباره</Button></div>}
    <div aria-live="polite" className={refreshing ? styles.refreshing : styles.visuallyHidden}>{refreshing ? 'در حال به‌روزرسانی اطلاعات…' : ''}</div>
    {loading ? <>
      <p role="status" className={styles.visuallyHidden}>در حال دریافت اطلاعات خانه…</p>
      <div className={styles.dashboardGrid}>
        <div className={styles.mainColumn}>
          <section aria-busy="true" aria-label="دسته‌ها" className={styles.panel}><h2>دسته‌ها</h2><Skeleton /><Skeleton /></section>
        </div>
        <aside className={styles.sidebar}>
          <section aria-busy="true" className={styles.panel}><h2>کارهای پیش رو</h2><Skeleton /></section>
        </aside>
      </div>
    </> : denied || (error && !home) ? <div className={styles.panel}><RequestError error={error} onRetry={retryAll} /></div> : home && <>
      <div className={styles.dashboardGrid}>
        <div className={styles.mainColumn}>
          <section aria-label="دسته‌ها">
            {!home.decks?.length ? <div className={styles.emptyState}>
              <p>هنوز دسته‌ای نداری. به یک کلاس بپیوند یا با دکمهٔ + پایین صفحه دستهٔ تازه بساز.</p>
              <div className={styles.inlineActions}><ButtonLink to="/groups">پیوستن به کلاس</ButtonLink><ButtonLink to="/decks?visibility=public">انتخاب از دسته‌ها</ButtonLink></div>
            </div> : <div className={styles.deckGrid}>{home.decks.map((deck) => <DeckCard key={deck.code} variant="dashboard" deck={deck} group={groups.find((item) => String(item.id) === String(deck.group))} onChange={refreshHome} />)}</div>}
          </section>
        </div>
        <aside className={styles.sidebar}>
          <UpcomingAssignments assignments={home.assignments || []} groups={groups} remote={groupsRemote} onOpenSchedule={() => setShowSchedule(true)} />
        </aside>
      </div>
      {showSchedule && <TodayScheduleModal groups={groups} groupsLoading={groupsRemote.loading} groupsError={groupsRemote.error} onRetryGroups={groupsRemote.refresh} onClose={() => setShowSchedule(false)} />}
      <ButtonLink {...create} variant="primary" aria-label="ساخت دسته" title="ساخت دسته" className={styles.createFab} onClick={dismissPointer}><span aria-hidden="true">+</span></ButtonLink>
      {!pointerSeen && <svg aria-hidden="true" data-testid="onboarding-pointer" className={styles.onboardingPointer} viewBox="0 0 120 114" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M114 18 C 88 0, 62 7, 51 25 C 39 44, 53 57, 63 50 C 76 41, 60 25, 39 34 C 16 44, 8 76, 18 108" />
        <path d="M6 90 Q 13 102, 18 108 Q 24 101, 28 89" />
      </svg>}
    </>}
  </div>;
}
function RequestError({ error, onRetry }) {
  const alert = useRef(null);
  useEffect(() => { alert.current?.focus(); }, [error]);
  const denied = error?.status === 403;
  return <div className={styles.requestError}>
    <p ref={alert} role="alert" tabIndex={-1}>{denied ? 'دسترسی شما تغییر کرده' : errorCopy}</p>
    <Button size="sm" variant="outline" fullWidth={false} onClick={onRetry}>{denied ? 'بررسی دوباره' : 'تلاش دوباره'}</Button>
  </div>;
}
function UpcomingAssignments({ assignments, groups, remote, onOpenSchedule }) {
  const upcoming = assignments.map((item) => {
    const group = groups.find((entry) => String(entry.id) === String(item.group));
    const legacy = item.ends_at && !item.due_date ? legacyDeadlineParts(item.ends_at, group?.timezone) : null;
    const date = item.due_date || legacy?.date;
    const deadline = date ? `${date}T${item.due_time || legacy?.time || '23:59:59'}` : '\uffff';
    return { item, group, deadline };
  }).sort((first, second) => first.deadline.localeCompare(second.deadline)).slice(0, 3);
  return <section className={styles.panel} aria-labelledby="assignments-heading">
    <header className={styles.panelHeader}>
      <h2 id="assignments-heading">کارهای پیش رو{upcoming.length > 0 && ` (${upcoming.length.toLocaleString('fa-IR')})`}</h2>
      <Button variant="outline" size="sm" fullWidth={false} onClick={onOpenSchedule}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
        برنامهٔ امروز
      </Button>
    </header>
    {remote.error && <div className={styles.requestError}>
      <p role="alert">{errorCopy}</p>
      <Button size="sm" variant="outline" fullWidth={false} onClick={remote.refresh}>تلاش دوباره</Button>
    </div>}
    {upcoming.length ? <ul className={styles.taskList}>{upcoming.map(({ item, group }) => <li key={item.id}>
      <Link className={styles.task} to={item.group ? `/assignments?group=${item.group}` : '/assignments'}>
        <span><strong>{item.title}</strong><span className={styles.taskMeta}>{[item.group_name || group?.name, assignmentDeadline(item, group?.timezone)].filter(Boolean).join(' · ')}</span>
          {Object.hasOwn(personalStatusLabels, item.personal_status) && <span className={styles.taskStatus} data-overdue={item.personal_status === 'overdue'}><span aria-hidden="true">{item.personal_status === 'done' ? '✓' : item.personal_status === 'overdue' ? '!' : '○'}</span> {personalStatusLabels[item.personal_status]}</span>}
        </span><span aria-hidden="true" className={styles.taskArrow}>→</span>
      </Link>
    </li>)}</ul> : <><p>کاری برای انجام نداری.</p><ButtonLink to="/assignments">همهٔ کارها</ButtonLink></>}
  </section>;
}
