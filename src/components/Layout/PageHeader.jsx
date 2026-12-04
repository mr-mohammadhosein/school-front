import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import ButtonLink from '../Button/ButtonLink';
import styles from './PageHeader.module.css';
const titles = { '/': 'خانه', '/decks': 'دسته‌های مطالعه', '/groups': 'کلاس‌ها', '/resources': 'منابع آموزشی', '/assignments': 'کارهای کلاس', '/profile': 'پروفایل من' };
export default function PageHeader() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return <header className={styles.header}>
    <h1 className={styles.title}>{titles[pathname] || 'کلاس'}</h1>
    {pathname === '/' && <form className={styles.search} role="search" aria-label="جست‌وجوی دسته‌ها" onSubmit={(e) => { e.preventDefault(); const term = new FormData(e.currentTarget).get('search').trim(); navigate(`/decks?${new URLSearchParams({ search: term })}`); }}>
      <input name="search" defaultValue={params.get('search') || ''} type="search" placeholder="جست‌وجوی دسته…" aria-label="جست‌وجوی دسته" /><button type="submit" aria-label="جست‌وجو"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></svg></button>
    </form>}
    {pathname === '/' && <ButtonLink to="/study?mode=practice" variant="outline" className={styles.review} aria-label="مرور آزاد">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></svg>
      <span className={styles.reviewLabel}>مرور آزاد</span>
    </ButtonLink>}
  </header>;
}
