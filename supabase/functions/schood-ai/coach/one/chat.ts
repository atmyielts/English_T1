import { ANY, ANY_VERSION, anyPlain, anySay, type AnyText, type Locale, type OutButton, type OutMessage, type UpdateRequest, type UpdateResponse } from '../../../../../packages/coach-packs/src/mod.ts';
import type { RequestContext, WorkspaceAccess } from '../../types.ts';
import type { CoachRuntime } from '../runtime.ts';
import type { Enrollment, EnrollmentPatch } from '../store.ts';
import { DEFAULT_TZ, localParts } from '../time.ts';
import { activeOf, addNote, addPoint, fitState, MAX_SUBJECTS, readState, type OneState, type Subject } from './state.ts';

// One update of the one coach: the person, what is saved about them, and the messages
// going back.

type Values = Record<string, string | number>;

export class Chat {
  messages: OutMessage[] = [];
  toast: string | undefined;
  clearButtons = false;
  state: OneState;
  private patch: EnrollmentPatch = {};
  private dirty = false;

  private constructor(readonly ctx: RequestContext, readonly rt: CoachRuntime, readonly access: WorkspaceAccess, public enrollment: Enrollment, readonly request: UpdateRequest | null) {
    this.state = readState(enrollment.state);
  }

  /** Opens the learner's record, making it on first contact. */
  static async open(ctx: RequestContext, rt: CoachRuntime, locale: Locale, request: UpdateRequest | null): Promise<Chat> {
    const access = await ctx.workspace();
    let enrollment = await rt.store.ensureEnrollment({ userId: ctx.user.id, workspaceId: access.workspace.id, pack: ANY, packVersion: ANY_VERSION, locale });
    // Writing to the bot again after blocking it means they are back.
    if (request && enrollment.status === 'blocked') enrollment = (await rt.store.updateEnrollment(enrollment.id, enrollment.revision, { status: 'active' })) ?? enrollment;
    return new Chat(ctx, rt, access, enrollment, request);
  }

  get locale(): Locale { return this.enrollment.locale; }
  get store() { return this.rt.store; }
  get subject(): Subject | null { return activeOf(this.state); }
  get full(): boolean { return this.state.subjects.length >= MAX_SUBJECTS; }
  get tz() { return this.enrollment.settings.timeZone ?? DEFAULT_TZ; }
  get today() { return localParts(this.ctx.now(), this.tz).day; }
  get usedToday() { return this.state.day?.day === this.today ? this.state.day.used : 0; }

  say(key: AnyText, values: Values = {}) { return anySay(this.locale, key, values); }
  plain(key: AnyText, values: Values = {}) { return anyPlain(this.locale, key, values); }
  text(html: string, buttons?: OutButton[][]) { this.messages.push({ kind: 'text', html, ...(buttons?.length ? { buttons } : {}) }); }
  /** Whose rows these are, for the store. */
  get who() { return { userId: this.enrollment.userId, pack: ANY }; }
  button(key: AnyText, data: string): OutButton { return { text: this.plain(key), data }; }
  stale() { this.toast = this.plain('old_button'); }

  touch() { this.dirty = true; }
  update(patch: EnrollmentPatch) { Object.assign(this.patch, patch); Object.assign(this.enrollment, patch); this.dirty = true; }
  setLocale(locale: Locale) { if (locale !== this.enrollment.locale) this.update({ locale }); }

  /** Counts one free message before the AI is called, so many messages at once cannot get past the limit. */
  async takeDay(perDay: number): Promise<boolean> {
    for (let attempt = 0; attempt < 5; attempt++) {
      if (this.usedToday >= perDay) return false;
      this.state.day = { day: this.today, used: this.usedToday + 1 };
      const saved = await this.store.updateEnrollment(this.enrollment.id, this.enrollment.revision, { ...this.patch, state: { ...this.state } });
      if (saved) { this.enrollment = saved; this.patch = {}; this.dirty = false; return true; }
      const fresh = await this.store.enrollment(this.enrollment.userId, ANY);
      if (!fresh) return false;
      this.enrollment = fresh;
      this.state = readState(fresh.state);
    }
    return false;
  }
  giveBackDay() { if (this.state.day && this.state.day.used > 0) { this.state.day.used -= 1; this.touch(); } }

  /** Saves only when nothing else was saved since it was opened. */
  async commit(): Promise<boolean> {
    if (!this.dirty) return true;
    const saved = await this.store.updateEnrollment(this.enrollment.id, this.enrollment.revision, { ...this.patch, state: { ...fitState(this.state) } });
    if (saved) { this.enrollment = saved; this.patch = {}; this.dirty = false; }
    return !!saved;
  }

  /**
   * Saves with the revision check. When another message was answered meanwhile, its result
   * stays, and only what cannot conflict is added to it: notes, a new subject, the count.
   */
  async save(): Promise<void> {
    if (await this.commit()) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      const fresh = await this.store.enrollment(this.enrollment.userId, ANY);
      if (!fresh) return;
      const newer = readState(fresh.state);
      for (const subject of this.state.subjects) {
        const other = newer.subjects.find((entry) => entry.id === subject.id);
        if (other) { for (const note of subject.notes) addNote(other, note); for (const point of subject.points) addPoint(other, point.text); }
        else if (subject.id === this.state.active && newer.subjects.length < MAX_SUBJECTS && !subject.checks.asked) newer.subjects.push(subject);
      }
      const merged = await this.store.updateEnrollment(fresh.id, fresh.revision, { ...this.patch, state: { ...fitState(newer) } });
      if (merged) { this.enrollment = merged; this.state = newer; this.patch = {}; this.dirty = false; return; }
    }
    console.error(JSON.stringify({ event: 'schood_one_coach_save_lost', request_id: this.ctx.requestId }));
  }

  response(): UpdateResponse {
    return { messages: this.messages, ...(this.toast ? { toast: this.toast } : {}), ...(this.clearButtons ? { clearButtons: true } : {}) };
  }
}
