import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthContext } from '../../src/contexts/auth-context';
import { backendApi } from '../../src/services/backendApi';
import { AuthProvider } from '../../src/contexts/AuthContext';
import { pendingInvite, rememberInvite } from '../../src/utils/destination';
import Account from '../../src/pages/Account/Account';
import Invite from '../../src/pages/Invite/Invite';
import Login from '../../src/pages/Login/Login';
import DecksPage from '../../src/pages/DecksPage/DecksPage';
import DeckEdit from '../../src/pages/DeckEdit/DeckEdit';
import DashboardHome from '../../src/pages/DashboardHome/DashboardHome';
import Study from '../../src/pages/Study/Study';
import PageHeader from '../../src/components/Layout/PageHeader';
import PublicationActions from '../../src/components/PublicationActions/PublicationActions';
import InviteLinks from '../../src/components/InviteLinks/InviteLinks';
import GroupMembersModal from '../../src/components/GroupMembersModal/GroupMembersModal';
import ClassPage from '../../src/pages/ClassPage/ClassPage';
import { ToastProvider } from '../../src/contexts/ToastContext';

vi.mock('../../src/services/backendApi', () => ({ backendApi: {
  auth: { register: vi.fn(), verifyEmail: vi.fn(), resendEmail: vi.fn(), token: vi.fn(), google: vi.fn() },
  profile: { me: vi.fn() }, home: vi.fn(),
  inviteLinks: { preview: vi.fn(), accept: vi.fn() },
  groups: { list: vi.fn(), retrieve: vi.fn(), day: vi.fn(), inviteLinks: vi.fn(), createInviteLink: vi.fn(), revokeInviteLink: vi.fn() },
  categories: { list: vi.fn(), decks: vi.fn() }, subjects: { list: vi.fn() },
  flashcards: { list: vi.fn(), create: vi.fn(), bulkAdd: vi.fn(), partialUpdate: vi.fn() },
  decks: { list: vi.fn(), retrieve: vi.fn(), create: vi.fn(), partialUpdate: vi.fn(), submit: vi.fn(), publish: vi.fn(), reject: vi.fn(), toggleFollow: vi.fn(), reading: vi.fn() },
  study: { enrollment: vi.fn(), dueCards: vi.fn(), dueCardsByDeck: vi.fn() },
} }));
const token = 'a'.repeat(43);
const member = { id: 1, name: 'کلاس اول', current_role: 'member', is_member: true };
const manager = { ...member, current_role: 'admin' };
const deck = { code: 'ABC', title: 'دستهٔ آزمایشی', creator: 'student', visibility: 'class', group: 1, publication_status: 'draft', card_count: 0, categories: [] };
function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname}{location.search}</output>; }
function mount(element, { path = '/', route = '*', auth = { token: 'access', user: { username: 'student' } } } = {}) {
  return render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={auth}><ToastProvider><Routes><Route path={route} element={element} /><Route path="*" element={<Location />} /></Routes><Location /></ToastProvider></AuthContext.Provider></MemoryRouter>);
}
beforeEach(() => {
  vi.resetAllMocks();
  backendApi.profile.me.mockResolvedValue({ username: 'student', name: 'دانش‌آموز' });
  backendApi.groups.list.mockResolvedValue([member]);
  backendApi.groups.retrieve.mockResolvedValue(member);
  backendApi.subjects.list.mockResolvedValue({ count: 0, results: [], next: null });
  backendApi.categories.list.mockResolvedValue({ count: 0, results: [], next: null });
  backendApi.flashcards.list.mockResolvedValue({ count: 0, results: [], next: null });
});

describe('dashboard acceptance', () => {
  const home = { due_count: 42, review_count: 8, new_remaining: 7, assignments: [], decks: [] };
  const publishedDeck = { ...deck, creator: 'another-user', publication_status: 'published' };
  function openDashboard() {
    return render(<MemoryRouter><AuthContext.Provider value={{ user: { username: 'student' } }}><Routes>
      <Route path="/" element={<><PageHeader /><DashboardHome /></>} />
      <Route path="/study/:code?" element={<Study />} />
      <Route path="/deck/new" element={<p>مودال ساخت دسته</p>} />
    </Routes><Location /></AuthContext.Provider></MemoryRouter>);
  }
  beforeEach(() => {
    localStorage.clear();
    backendApi.home.mockResolvedValue(home);
    backendApi.groups.list.mockResolvedValue([]);
  });
  it('opens a deck review from the card and reloads home on return', async () => {
    const studyingDeck = { ...publishedDeck, is_studying: true };
    backendApi.home.mockResolvedValue({ ...home, decks: [studyingDeck] });
    backendApi.study.dueCardsByDeck.mockResolvedValue([]);
    openDashboard();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('خانه');
    await screen.findByRole('heading', { name: studyingDeck.title });
    await userEvent.click(screen.getByRole('button', { name: 'مرور' }));
    expect(screen.getByTestId('location').textContent).toBe('/study/ABC');
    await screen.findByText('کارتی برای مرور باقی نمانده');
    await userEvent.click(screen.getByRole('link', { name: 'بازگشت' }));
    await screen.findByRole('heading', { name: studyingDeck.title });
    expect(backendApi.home).toHaveBeenCalledTimes(2);
  });
  it('opens practice from the header link with no disabled review action', async () => {
    backendApi.home.mockResolvedValue({ ...home, due_count: 0, new_remaining: 0 });
    backendApi.decks.list.mockResolvedValue([{ ...publishedDeck, is_following: true }]);
    backendApi.decks.reading.mockResolvedValue([{ id: 1, position: 0, front: 'پرسش تمرینی', back: 'پاسخ تمرینی' }]);
    openDashboard();
    const practice = await screen.findByRole('link', { name: 'مرور آزاد' });
    expect(practice.getAttribute('href')).toBe('/study?mode=practice');
    await userEvent.click(practice);
    expect(screen.getByTestId('location').textContent).toBe('/study?mode=practice');
    await screen.findByText('پرسش تمرینی');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('removes the review hero and exposes practice in the header', async () => {
    openDashboard();
    await screen.findByText(/هنوز دسته‌ای نداری/);
    expect(screen.queryByRole('region', { name: /مرور امروز/ })).toBeNull();
    expect(screen.queryByText('وقت مرور کارت‌هاست')).toBeNull();
    expect(screen.getByRole('link', { name: 'مرور آزاد' })).toBeTruthy();
  });
  it('shows the empty deck links, the create FAB and the onboarding pointer', async () => {
    openDashboard();
    const empty = (await screen.findByText(/هنوز دسته‌ای نداری/)).parentElement;
    expect(within(empty).getByRole('link', { name: 'پیوستن به کلاس' }).getAttribute('href')).toBe('/groups');
    expect(within(empty).getByRole('link', { name: 'انتخاب از دسته‌ها' }).getAttribute('href')).toBe('/decks?visibility=public');
    expect(within(empty).queryByRole('link', { name: 'ساخت دسته' })).toBeNull();
    const fab = screen.getByRole('link', { name: 'ساخت دسته' });
    expect(fab.getAttribute('href')).toBe('/deck/new');
    expect(screen.getByTestId('onboarding-pointer')).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: 'برنامهٔ امروز' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('هنوز عضو کلاسی نیستی.')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'پیوستن به کلاس' }).getAttribute('href')).toBe('/groups');
  });
  it('dismisses the onboarding pointer for good when the FAB is clicked', async () => {
    openDashboard();
    const fab = await screen.findByRole('link', { name: 'ساخت دسته' });
    expect(screen.getByTestId('onboarding-pointer')).toBeTruthy();
    await userEvent.click(fab);
    expect(localStorage.getItem('kooleh:onboarding:create-fab')).toBe('1');
    expect(screen.queryByTestId('onboarding-pointer')).toBeNull();
    expect(screen.getByTestId('location').textContent).toBe('/deck/new');
  });
  it('hides the onboarding pointer once the user has a deck', async () => {
    backendApi.home.mockResolvedValue({ ...home, decks: [publishedDeck] });
    openDashboard();
    await screen.findByRole('heading', { name: publishedDeck.title });
    expect(screen.getByRole('link', { name: 'ساخت دسته' })).toBeTruthy();
    expect(screen.queryByTestId('onboarding-pointer')).toBeNull();
  });
  it('hides the onboarding pointer when the key is already set', async () => {
    localStorage.setItem('kooleh:onboarding:create-fab', '1');
    openDashboard();
    await screen.findByText(/هنوز دسته‌ای نداری/);
    expect(screen.queryByTestId('onboarding-pointer')).toBeNull();
  });
  it('isolates groups failure and retries only that section', async () => {
    backendApi.home.mockResolvedValue({ ...home, decks: [publishedDeck] });
    backendApi.groups.list.mockRejectedValueOnce(new Error('groups unavailable')).mockResolvedValue([member]);
    openDashboard();
    const tasks = await screen.findByRole('region', { name: /کارهای پیش رو/ });
    const alert = await within(tasks).findByRole('alert');
    expect(alert.textContent).toContain('دریافت اطلاعات انجام نشد');
    expect(screen.getByRole('heading', { name: publishedDeck.title })).toBeTruthy();
    expect(screen.queryByText('۴۲')).toBeNull();
    expect(backendApi.groups.day).not.toHaveBeenCalled();
    await userEvent.click(within(tasks).getByRole('button', { name: 'تلاش دوباره' }));
    await waitFor(() => expect(within(tasks).queryByRole('alert')).toBeNull());
    expect(backendApi.groups.list).toHaveBeenCalledTimes(2);
    expect(backendApi.home).toHaveBeenCalledTimes(1);
  });
  it('loads the day schedule only when the modal opens and restores focus on Escape', async () => {
    backendApi.groups.list.mockResolvedValue([member]);
    backendApi.groups.day.mockResolvedValue({ date: '2026-11-25', slots: [{ period: 1, subject: null }, { period: 2, subject: 10, subject_name: 'ریاضی' }] });
    openDashboard();
    const tasks = await screen.findByRole('region', { name: /کارهای پیش رو/ });
    expect(backendApi.groups.day).not.toHaveBeenCalled();
    const opener = within(tasks).getByRole('button', { name: 'برنامهٔ امروز' });
    await userEvent.click(opener);
    const dialog = await screen.findByRole('dialog');
    expect(document.activeElement).toBe(dialog);
    expect(backendApi.groups.day).toHaveBeenCalledWith(1);
    await within(dialog).findByText('ریاضی');
    expect(within(dialog).getByText('کلاس اول')).toBeTruthy();
    expect(within(dialog).getByText('۴ آذر ۱۴۰۵')).toBeTruthy();
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
  it('switches the class inside the modal when more than one group exists', async () => {
    backendApi.groups.list.mockResolvedValue([member, { id: 2, name: 'کلاس دوم', is_member: true }]);
    backendApi.groups.day.mockImplementation((id) => Promise.resolve({ date: '2026-11-25', slots: [{ period: 1, subject: id, subject_name: id === 1 ? 'ریاضی' : 'علوم' }] }));
    openDashboard();
    await userEvent.click(await screen.findByRole('button', { name: 'برنامهٔ امروز' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('ریاضی');
    await userEvent.selectOptions(within(dialog).getByLabelText('کلاس برنامهٔ امروز'), '2');
    await within(dialog).findByText('علوم');
    expect(backendApi.groups.day).toHaveBeenCalledWith(2);
  });
  it('lists the three closest assignments and uses only server status', async () => {
    backendApi.home.mockResolvedValue({ ...home, assignments: [
      { id: 4, group: 1, title: 'موعد چهارم', due_date: '2026-11-29' },
      { id: 3, group: 1, title: 'بدون وضعیت', due_date: '2026-11-27' },
      { id: 1, group: 1, title: 'موعد اول', due_date: '2026-11-26', personal_status: 'overdue' },
      { id: 2, group: 1, title: 'موعد دوم', due_date: '2026-11-26', personal_status: 'done' },
    ] });
    openDashboard();
    const tasks = await screen.findByRole('region', { name: /کارهای پیش رو/ });
    expect(within(tasks).getByText('عقب‌افتاده').closest('a').getAttribute('href')).toBe('/assignments?group=1');
    expect(within(tasks).getAllByRole('listitem')).toHaveLength(3);
    expect(within(tasks).queryByText('موعد چهارم')).toBeNull();
    expect(within(tasks).queryByText('انجام‌نشده')).toBeNull();
  });
  it('supports menu keyboard navigation, excludes unauthorized actions and enrolls before study', async () => {
    backendApi.home.mockResolvedValue({ ...home, decks: [{ ...publishedDeck, is_studying: true }, { ...publishedDeck, code: 'NEW', title: 'دستهٔ تازه' }] });
    backendApi.study.enrollment.mockResolvedValue({ is_active: true });
    backendApi.study.dueCardsByDeck.mockResolvedValue([]);
    openDashboard();
    const user = userEvent.setup();
    const trigger = await screen.findByRole('button', { name: `گزینه‌های ${publishedDeck.title}` });
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement.textContent).toBe('دنبال‌کردن');
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['دنبال‌کردن', 'توقف مطالعه']);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement.textContent).toBe('توقف مطالعه');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await user.click(screen.getByRole('button', { name: 'شروع مطالعه' }));
    await screen.findByRole('heading', { name: 'مرور دسته' });
    expect(backendApi.study.enrollment).toHaveBeenCalledWith('NEW', true);
    expect(screen.getByTestId('location').textContent).toBe('/study/NEW');
  });
});
describe('invitation and account flows', () => {
  it('preserves destination through registration and email verification without joining or signing in', async () => {
    rememberInvite(`/invite/${token}`);
    const user = userEvent.setup();
    const view = mount(<Account />, { path: '/register', route: '/register', auth: {} });
    await user.type(screen.getByLabelText('ایمیل'), 'student@example.test');
    await user.type(screen.getByLabelText('رمز عبور'), 'test-password');
    await user.click(screen.getByRole('button', { name: 'ثبت‌نام' }));
    await screen.findByText(/لینک تأیید برای ایمیل شما/);
    expect(backendApi.auth.register).toHaveBeenCalledWith({ email: 'student@example.test', password: 'test-password' });
    expect(localStorage.getItem('access_token')).toBe(null);
    expect(pendingInvite()).toBe(`/invite/${token}`);
    view.unmount();
    mount(<Account mode="verify" />, { path: '/verify-email/email-key', route: '/verify-email/:key', auth: {} });
    await user.click(screen.getByRole('button', { name: 'تأیید ایمیل' }));
    await screen.findByText(/ایمیل تأیید شد/);
    expect(backendApi.auth.verifyEmail).toHaveBeenCalledWith('email-key');
    expect(backendApi.inviteLinks.accept).not.toHaveBeenCalled();
    expect(pendingInvite()).toBe(`/invite/${token}`);
  });
  it('previews only; accepts once after an explicit click and clears return destination', async () => {
    backendApi.inviteLinks.preview.mockResolvedValue({ group_name: 'کلاس اول', group_description: '<b>متن ساده</b>', invite_destination: `/invite/${token}` });
    let resolveAccept;
    backendApi.inviteLinks.accept.mockImplementation(() => new Promise((resolve) => { resolveAccept = resolve; }));
    mount(<Invite />, { path: `/invite/${token}`, route: '/invite/:token' });
    await screen.findByText('کلاس اول');
    expect(screen.getByText('<b>متن ساده</b>').querySelector('b')).toBe(null);
    expect(backendApi.inviteLinks.accept).not.toHaveBeenCalled();
    const accept = screen.getByRole('button', { name: /پذیرش دعوت/ });
    fireEvent.click(accept); fireEvent.click(accept);
    expect(backendApi.inviteLinks.accept).toHaveBeenCalledTimes(1);
    resolveAccept({ group: 1, role: 'member' });
    await waitFor(() => expect(pendingInvite()).toBe(null));
    expect(screen.getAllByTestId('location').some((node) => node.textContent === '/groups/1')).toBe(true);
  });
  it('presents terminal invitation errors and never allows acceptance', async () => {
    backendApi.inviteLinks.preview.mockRejectedValue({ code: 'exhausted_invitation' });
    mount(<Invite />, { path: `/invite/${token}`, route: '/invite/:token' });
    expect((await screen.findByRole('alert')).textContent).toContain('ظرفیت');
    expect(screen.queryByRole('button', { name: /پذیرش/ })).toBe(null);
  });
  it('logs in with email and returns to invitation; renders no private destination externally', async () => {
    rememberInvite(`/invite/${token}`);
    backendApi.auth.token.mockResolvedValue({ access: 'access', refresh: 'refresh', user: { username: 'student' } });
    render(<MemoryRouter initialEntries={['/login']}><AuthProvider><ToastProvider><Routes><Route path="/login" element={<Login />} /><Route path="/invite/:token" element={<Location />} /></Routes></ToastProvider></AuthProvider></MemoryRouter>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('نام کاربری یا ایمیل'), 'student@example.test');
    await user.type(screen.getByLabelText('رمز عبور'), 'existing-password');
    await user.click(screen.getByRole('button', { name: 'ورود', exact: true }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/invite/${token}`));
    expect(backendApi.auth.token).toHaveBeenCalledWith({ email: 'student@example.test', password: 'existing-password' });
  });
});
describe('publication and lists', () => {
  it('allows authors to submit a draft but hides manager actions', async () => {
    backendApi.decks.submit.mockResolvedValue({ ...deck, publication_status: 'pending' });
    const onChange = vi.fn();
    mount(<PublicationActions content={deck} group={member} onChange={onChange} />);
    expect(screen.queryByRole('button', { name: 'انتشار', exact: true })).toBe(null);
    await userEvent.click(screen.getByRole('button', { name: 'ارسال برای تأیید' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ publication_status: 'pending' })));
  });
  it('requires rejection reason and exposes publish/reject only to managers', async () => {
    backendApi.decks.reject.mockResolvedValue({ ...deck, publication_status: 'rejected' });
    mount(<PublicationActions content={{ ...deck, publication_status: 'pending' }} group={manager} />);
    await userEvent.click(screen.getByRole('button', { name: 'رد پیشنهاد', exact: true }));
    await userEvent.type(screen.getByLabelText('دلیل رد'), 'سؤال را روشن‌تر بنویسید');
    await userEvent.click(screen.getByRole('button', { name: 'ثبت رد پیشنهاد' }));
    await waitFor(() => expect(backendApi.decks.reject).toHaveBeenCalledWith('ABC', 'سؤال را روشن‌تر بنویسید'));
  });
  it('retains filters across pages and resets page when filter changes', async () => {
    backendApi.decks.list.mockResolvedValue({ count: 42, results: [], previous: 'page=1', next: 'page=3' });
    mount(<DecksPage />, { path: '/decks?page=2&group=1&search=math' });
    await screen.findByRole('button', { name: 'بعدی' });
    await userEvent.click(screen.getByRole('button', { name: 'بعدی' }));
    await waitFor(() => expect(backendApi.decks.list).toHaveBeenLastCalledWith(expect.objectContaining({ group: '1', search: 'math', page: 3 })));
    await userEvent.selectOptions(screen.getByLabelText('انتشار'), 'pending');
    await waitFor(() => expect(backendApi.decks.list).toHaveBeenLastCalledWith(expect.objectContaining({ publication_status: 'pending', page: 1 })));
  });
  it('loads all card pages from flashcards and renders card text without HTML', async () => {
    backendApi.decks.retrieve.mockResolvedValue(deck);
    backendApi.flashcards.list.mockImplementation(async ({ page }) => page === '2' ? { results: [{ id: 2, position: 1, front: 'پرسش دوم', back: 'پاسخ دوم' }], next: null } : { results: [{ id: 1, position: 0, front: '<img src=x onerror=alert(1)>', back: '<b>پاسخ</b>' }], next: '?page=2' });
    mount(<DeckEdit />, { path: '/deck/ABC', route: '/deck/:code' });
    await screen.findByText('پرسش دوم');
    expect(screen.getByText('<img src=x onerror=alert(1)>').querySelector('img')).toBe(null);
    await userEvent.click(screen.getAllByRole('button', { name: 'نمایش پاسخ' })[0]);
    expect(screen.getByText('<b>پاسخ</b>').querySelector('b')).toBe(null);
    expect(backendApi.flashcards.list).toHaveBeenCalledTimes(2);
  });
  it('keeps home summary separate from full lists and uses full count, not queue length', async () => {
    backendApi.home.mockResolvedValue({ due_count: 42, review_count: 3, recall_count: 2, new_remaining: 7, decks: [], assignments: [], today: [], links: {} });
    backendApi.groups.list.mockResolvedValue([]);
    mount(<DashboardHome />);
    await screen.findByText(/هنوز دسته‌ای نداری/);
    expect(screen.queryByText('۴۲')).toBeNull();
    expect(screen.queryByRole('link', { name: 'همهٔ دسته‌ها' })).toBe(null);
    expect(backendApi.decks.list).not.toHaveBeenCalled();
  });
  it('separates follow and study enrollment', async () => {
    backendApi.decks.list.mockResolvedValue({ count: 1, results: [{ ...deck, publication_status: 'published' }], next: null });
    backendApi.study.enrollment.mockResolvedValue({ is_active: true });
    mount(<DecksPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'فعال‌کردن مطالعه' }));
    await waitFor(() => expect(backendApi.study.enrollment).toHaveBeenCalledWith('ABC', true));
    expect(backendApi.decks.toggleFollow).not.toHaveBeenCalled();
  });
  it('never fetches invitation administration for ordinary members', () => {
    mount(<InviteLinks group={member} />);
    expect(backendApi.groups.inviteLinks).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'ساخت لینک دعوت' })).toBe(null);
  });
});

describe('creation and privacy boundaries', () => {
  it('creates a class deck with numeric destination IDs and excludes archived subjects', async () => {
    backendApi.subjects.list.mockResolvedValue({ results: [{ id: 2, group: 1, name: 'علوم', is_archived: false }, { id: 3, group: 1, name: 'قدیمی', is_archived: true }], next: null });
    backendApi.decks.create.mockResolvedValue({ ...deck, code: 'NEW' });
    mount(<DeckEdit />, { path: '/deck/new', route: '/deck/new' });
    await screen.findByLabelText('عنوان');
    await userEvent.type(screen.getByLabelText('عنوان'), 'دسته جدید');
    await userEvent.selectOptions(screen.getByLabelText('مقصد دسته'), 'class');
    await userEvent.selectOptions(screen.getByLabelText('کلاس'), '1');
    await screen.findByRole('option', { name: 'علوم' });
    expect(screen.queryByRole('option', { name: 'قدیمی' })).toBe(null);
    await userEvent.selectOptions(screen.getByLabelText('درس'), '2');
    await userEvent.click(screen.getByRole('button', { name: 'ذخیره و ادامه' }));
    await waitFor(() => expect(backendApi.decks.create).toHaveBeenCalledWith({ title: 'دسته جدید', description: '', category_ids: [], visibility: 'class', group: 1, subject: 2 }));
  });
  it('does not fetch internal content for a nonmember, even for a public class', async () => {
    backendApi.groups.retrieve.mockResolvedValue({ ...member, is_member: false, current_role: null, is_public: true });
    mount(<ClassPage />, { path: '/groups/1', route: '/groups/:id' });
    await screen.findByText(/ابتدا عضو شوید/);
    expect(backendApi.decks.list).not.toHaveBeenCalled();
    expect(backendApi.subjects.list).not.toHaveBeenCalled();
    expect(backendApi.groups.inviteLinks).not.toHaveBeenCalled();
  });
  it('shows issued raw invite only once, then lists only metadata', async () => {
    backendApi.groups.inviteLinks.mockResolvedValue([{ id: 7, uses: 0, max_uses: null, expires_at: '2026-11-14T00:00:00Z', revoked_at: null }]);
    backendApi.groups.createInviteLink.mockResolvedValue({ id: 7, token });
    const view = mount(<InviteLinks group={manager} />);
    await userEvent.click(screen.getByRole('button', { name: 'ساخت لینک دعوت' }));
    await screen.findByLabelText('لینک تازه');
    expect(backendApi.groups.createInviteLink).toHaveBeenCalledWith(1, { expires_in_days: 7, max_uses: null });
    view.unmount();
    mount(<InviteLinks group={manager} />);
    await screen.findByRole('button', { name: 'ابطال لینک' });
    expect(screen.queryByLabelText('لینک تازه')).toBe(null);
  });
  it('keeps keyboard focus in the member dialog and restores the trigger on dismissal', async () => {
    const trigger = document.createElement('button'); document.body.appendChild(trigger); trigger.focus();
    const onClose = vi.fn();
    const view = mount(<GroupMembersModal group={{ ...member, isMember: true, members: [] }} onClose={onClose} />);
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);
    await userEvent.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}'); expect(onClose).toHaveBeenCalledTimes(1);
    view.unmount(); expect(document.activeElement).toBe(trigger); trigger.remove();
  });
});
