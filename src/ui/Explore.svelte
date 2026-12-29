<script lang="ts">
  import Dictation from './Dictation.svelte';
  import { onMount, untrack } from 'svelte';
  import { addCause, getExploration, normalizeLabel, removeCause, setCauseIntensity, updateExploration } from '../core/checkin';
  import { DOMAIN_IDS, DOMAINS, type DomainId } from '../core/domains';
  import { pastCauses } from '../core/history';
  import { AREAS, type AreaId } from '../core/needs';
  import type { Cause, ChatMessage, CheckIn, Exploration } from '../core/types';
  import { openingQuestion, ProviderError, type Provider, type SuggestedCause } from '../providers/types';
  import Scale from './Scale.svelte';

  let {
    checkIn,
    areaId,
    provider,
    past = [],
    change,
    done,
    onCrisis,
  }: {
    checkIn: CheckIn;
    areaId: AreaId;
    provider: Provider;
    /** Gespeicherte Check-ins (nur entsperrt), für Vorschläge aus dem Verlauf */
    past?: CheckIn[];
    change: (c: CheckIn) => void;
    done: () => void;
    onCrisis: () => void;
  } = $props();

  const area = $derived(AREAS[areaId]);
  const exploration = $derived(getExploration(checkIn, areaId));

  let offered = $state<SuggestedCause[]>([]);
  let pendingCauses = $state(0);
  const loadingCauses = $derived(pendingCauses > 0);
  let draft = $state('');
  let streaming = $state<string | null>(null);
  let error = $state('');
  let ownLabel = $state('');
  let ownDomain = $state<DomainId>('other');
  let log = $state<HTMLElement>();
  const controllers = new Set<AbortController>();

  /** Aus dem Verlauf zunächst nur wenige zeigen, damit sie die neuen Vorschläge nicht verdrängen. */
  const HISTORY_STEP = 3;
  let historyShown = $state(HISTORY_STEP);
  const isTaken = (label: string) => exploration.causes.some((c) => normalizeLabel(c.label) === normalizeLabel(label));
  const fromHistory = $derived(pastCauses(past, areaId, checkIn.id).filter((c) => !isTaken(c.label)));
  const visibleHistory = $derived(fromHistory.slice(0, historyShown));

  const known = () => [...exploration.causes.map((c) => c.label), ...offered.map((c) => c.label)];
  const visibleOffers = $derived(
    offered.filter((o) => !isTaken(o.label) && !visibleHistory.some((h) => normalizeLabel(h.label) === normalizeLabel(o.label))),
  );
  const ago = (t: number) => {
    const days = Math.round((Date.now() - t) / 86_400_000);
    return days < 1 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`;
  };

  /** Liest immer den aktuellen Stand, auch nach einem await. */
  const save = (update: (e: Exploration) => Exploration) => change(updateExploration(checkIn, update(getExploration(checkIn, areaId))));

  const message = (e: unknown) => (e instanceof ProviderError ? e.message : 'Das hat nicht geklappt. Versuch es bitte noch einmal.');

  onMount(() => {
    untrack(() => {
      if (!exploration.chat.length) save((e) => ({ ...e, chat: [{ role: 'assistant', text: openingQuestion(areaId, checkIn.needs[areaId]) }] }));
      resort();
      void loadCauses(6);
    });
    return () => controllers.forEach((c) => c.abort());
  });

  $effect(() => {
    void exploration.chat.length;
    void streaming;
    log?.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  });

  async function loadCauses(count: number) {
    const controller = new AbortController();
    controllers.add(controller);
    pendingCauses++;
    try {
      const result = await provider.suggestCauses(
        { checkIn, areaId, chat: getExploration(checkIn, areaId).chat, known: known() },
        count,
        controller.signal,
      );
      if (result.crisis) onCrisis();
      const seen = new Set(known().map(normalizeLabel));
      // Neues aus dem Gespräch zuerst.
      offered = [...result.causes.filter((c) => !seen.has(normalizeLabel(c.label))), ...offered];
    } catch (e) {
      if (!controller.signal.aborted) error = message(e);
    } finally {
      controllers.delete(controller);
      pendingCauses--;
    }
  }

  async function send(event: Event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || streaming !== null) return;
    draft = '';
    error = '';
    save((e) => ({ ...e, chat: [...e.chat, { role: 'user', text }] }));
    const chat = getExploration(checkIn, areaId).chat;
    void loadCauses(3);

    const controller = new AbortController();
    controllers.add(controller);
    streaming = '';
    try {
      for await (const piece of provider.reply({ checkIn, areaId, chat, known: known() }, controller.signal)) streaming += piece;
      const reply = streaming.trim();
      if (reply) save((e) => ({ ...e, chat: [...e.chat, { role: 'assistant', text: reply }] }));
    } catch (e) {
      if (!controller.signal.aborted) error = message(e);
    } finally {
      controllers.delete(controller);
      streaming = null;
    }
  }

  function take(cause: SuggestedCause, origin: Cause['origin'] = 'suggested') {
    save((e) => addCause(e, { ...cause, origin }));
  }

  function addOwn(event: Event) {
    event.preventDefault();
    if (!ownLabel.trim()) return;
    take({ label: ownLabel, domain: ownDomain }, 'own');
    ownLabel = '';
    ownDomain = 'other';
  }

  const taken = (text: string) => exploration.causes.some((c) => normalizeLabel(c.label) === normalizeLabel(text.slice(0, 80)));
  /**
   * Reihenfolge der Gründe. Wird nur beim Loslassen eines Reglers neu berechnet, damit
   * die Liste beim Ziehen nicht springt. Neue Gründe stehen bis dahin oben.
   */
  let order = $state<string[]>([]);
  const resort = () =>
    (order = [...getExploration(checkIn, areaId).causes].sort((a, b) => b.intensity - a.intensity).map((c) => c.id));
  const rank = (id: string) => order.indexOf(id);
  const sorted = $derived([...exploration.causes].sort((a, b) => rank(a.id) - rank(b.id)));
</script>

<section class="page wide">
  <header class="top">
    <span class="emoji" aria-hidden="true">{area.emoji}</span>
    <div>
      <h1>{area.label}</h1>
      <p class="muted small">{area.maslow} · eingeschätzt mit {checkIn.needs[areaId]} von 10</p>
    </div>
  </header>

  <div class="columns">
    <div class="chat card">
      <div class="log" bind:this={log} aria-live="polite">
        {#each exploration.chat as m, i (i)}
          <div class={['msg', m.role]}>
            <p>{m.text}</p>
            {#if m.role === 'user' && !taken(m.text)}
              <button class="link small" onclick={() => take({ label: m.text, domain: 'other' }, 'own')}>+ als Grund festhalten</button>
            {/if}
          </div>
        {/each}
        {#if streaming !== null}
          <div class="msg assistant"><p>{streaming || '…'}</p></div>
        {/if}
      </div>
      <form class="send" onsubmit={send}>
        <textarea class="field" rows="2" bind:value={draft} placeholder="Schreib, was dir einfällt …" aria-label="Deine Antwort"
          onkeydown={(e) => e.key === 'Enter' && !e.shiftKey && send(e)}></textarea>
        <button class="btn primary" disabled={!draft.trim() || streaming !== null}>Senden</button>
      </form>
      <Dictation ontext={(text) => (draft = draft.trim() ? `${draft.trimEnd()} ${text}` : text)} />
      {#if !provider.understandsText}
        <p class="muted small">Demo ohne KI: Die Nachfragen sind vorbereitet und gehen nicht auf deinen Text ein.</p>
      {/if}
      {#if error}<p class="warn small" role="alert">{error}</p>{/if}
    </div>

    <div class="stack">
      <div class="card stack">
        {#if visibleHistory.length}
          <div class="history">
            <h2>Aus deinem Verlauf</h2>
            <p class="muted small">Gründe, die du früher bei {area.label} festgehalten hast.</p>
            <div class="chips">
              {#each visibleHistory as cause (cause.label)}
                <button class="chip past" onclick={() => take(cause, 'history')}
                  title="{cause.count}× festgehalten, zuletzt {ago(cause.lastAt)}, Ø Stärke {cause.averageIntensity.toLocaleString('de-DE')}">
                  ↺ {cause.label} <span class="count">{cause.count}×</span>
                </button>
              {/each}
            </div>
            {#if fromHistory.length > historyShown}
              <button class="link small" onclick={() => (historyShown += HISTORY_STEP)}>
                Weitere aus dem Verlauf ({fromHistory.length - historyShown})
              </button>
            {/if}
          </div>
        {/if}
        <h2>Könnte das mitspielen?</h2>
        {#if visibleOffers.length}
          <div class="chips">
            {#each visibleOffers as cause (cause.label)}
              <button class="chip" onclick={() => take(cause)} title={DOMAINS[cause.domain].label}>+ {cause.label}</button>
            {/each}
          </div>
        {:else if !loadingCauses}
          <p class="muted small">{provider.understandsText ? 'Erzähl mehr, dann kommen Vorschläge aus dem Gespräch.' : 'Keine weiteren Vorschläge. Ergänze eigene Gründe.'}</p>
        {/if}
        {#if loadingCauses}<p class="muted small" role="status">Suche nach möglichen Gründen …</p>{/if}

        <form class="own" onsubmit={addOwn}>
          <input class="field" bind:value={ownLabel} maxlength="80" placeholder="Eigener Grund …" aria-label="Eigener Grund" />
          <select class="field" bind:value={ownDomain} aria-label="Lebensbereich">
            {#each DOMAIN_IDS as id (id)}<option value={id}>{DOMAINS[id].label}</option>{/each}
          </select>
          <button class="btn" disabled={!ownLabel.trim()}>Hinzufügen</button>
        </form>
      </div>

      <div class="card stack">
        <h2>Meine Gründe</h2>
        {#if !sorted.length}
          <p class="muted small">Noch nichts festgehalten. Tippe oben einen Vorschlag an oder schreib einen eigenen.</p>
        {/if}
        {#each sorted as cause (cause.id)}
          <div class="cause">
            <div class="head">
              <strong>{cause.label}</strong>
              {#if cause.origin === 'history'}<span class="badge" title="Aus einem früheren Check-in übernommen">aus dem Verlauf</span>{/if}
              <button class="remove" aria-label="{cause.label} entfernen" onclick={() => save((e) => removeCause(e, cause.id))}>×</button>
            </div>
            <select class="domain small" value={cause.domain} aria-label="Lebensbereich von {cause.label}"
              onchange={(ev) => save((e) => ({ ...e, causes: e.causes.map((c) => (c.id === cause.id ? { ...c, domain: ev.currentTarget.value as DomainId } : c)) }))}>
              {#each DOMAIN_IDS as id (id)}<option value={id}>{DOMAINS[id].label}</option>{/each}
            </select>
            <Scale value={cause.intensity} label="Wie stark trägt {cause.label} bei?" low="kaum" high="sehr stark"
              onchange={(v) => save((e) => setCauseIntensity(e, cause.id, v))} oncommit={resort} />
          </div>
        {/each}
      </div>
    </div>
  </div>

  <div class="actions">
    <button class="btn primary" onclick={done}>Fertig mit {area.label}</button>
  </div>
</section>

<style>
  .wide { max-width: 72rem; }
  .top { display: flex; gap: 0.8rem; align-items: center; }
  .top .emoji { font-size: 2.2rem; }
  h2 { font-size: 1rem; }
  .columns { display: grid; gap: 1rem; align-items: start; }
  @media (min-width: 900px) { .columns { grid-template-columns: 1.1fr 1fr; } .chat { position: sticky; top: 0.5rem; } }
  .chat { display: grid; gap: 0.75rem; }
  .log { max-height: min(55dvh, 32rem); min-height: 10rem; overflow-y: auto; display: flex; flex-direction: column; gap: 0.6rem; padding: 0.2rem; }
  .msg { max-width: 88%; display: grid; justify-items: start; gap: 0.2rem; }
  .msg p { padding: 0.6rem 0.85rem; border-radius: 16px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .msg.assistant p { background: var(--open); border-bottom-left-radius: 4px; }
  .msg.user { align-self: flex-end; justify-items: end; }
  .msg.user p { background: var(--center); color: var(--on-center); border-bottom-right-radius: 4px; }
  .history { display: grid; gap: 0.5rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--line); }
  .history .link { justify-self: start; }
  .chip.past { border-style: dashed; }
  .count { color: var(--muted); font-size: 0.85em; margin-left: 0.2rem; }
  .badge { font-size: 0.75rem; color: var(--muted); border: 1px dashed var(--line); border-radius: 999px; padding: 0.05rem 0.5rem; white-space: nowrap; }
  .link { border: 0; background: none; color: var(--muted); text-decoration: underline; padding: 0.2rem 0.3rem; }
  .send { display: flex; gap: 0.5rem; align-items: end; }
  .send textarea { resize: vertical; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.45rem; }
  .own { display: grid; grid-template-columns: 1fr auto; gap: 0.5rem; }
  .own input { grid-column: 1 / -1; }
  .cause { display: grid; gap: 0.25rem; padding-top: 0.6rem; border-top: 1px solid var(--line); }
  .cause:first-of-type { border-top: 0; padding-top: 0; }
  .head strong { margin-right: auto; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
  .domain { justify-self: start; border: 1px solid var(--line); border-radius: 999px; padding: 0.15rem 0.6rem; background: var(--surface); color: var(--muted); }
  .remove { border: 0; background: none; font-size: 1.3rem; color: var(--muted); min-width: 40px; min-height: 40px; }
  .warn { color: var(--reason); font-weight: 600; }
</style>
