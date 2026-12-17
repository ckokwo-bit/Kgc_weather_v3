// Contrôleur du conseiller IA KGCAI (chat.html — 5 messages gratuits/jour, puis 15 coins/message)
(function () {
  const DAILY_FREE_LIMIT = 5;
  const CHAT_COIN_COST = 15;
  let activeConversationId = null;
  let conversations = [];
  let isSending = false;
  let isQuotaDepleted = false;
  let paidCoinModeUnlocked = false;
  let lastQuota = null;

  function tr(key, fallback) {
    return window.i18n ? window.i18n.t(key, fallback) : fallback;
  }

  function getCoinsBalance() {
    if (lastQuota && Number.isFinite(Number(lastQuota.kgc_coins ?? lastQuota.coins))) {
      return Number(lastQuota.kgc_coins ?? lastQuota.coins);
    }
    return window.coins ? window.coins.getBalance() : 0;
  }

  function renderConversations(listEl) {
    if (!listEl) return;
    if (!conversations.length) {
      listEl.innerHTML = '<li class="text-xs text-muted">Aucune conversation récente.</li>';
      return;
    }
    const esc = window.escapeHtml || ((v) => String(v ?? ''));
    listEl.innerHTML = conversations
      .map(
        (c) => `
        <li>
          <button type="button" class="admin-nav-btn w-full ${c.id === activeConversationId ? 'is-active' : ''}" data-conv-id="${esc(c.id)}">
            ${esc(c.title)}
          </button>
        </li>`
      )
      .join('');

    listEl.querySelectorAll('[data-conv-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeConversationId = btn.dataset.convId;
        const found = conversations.find((x) => x.id === activeConversationId);
        renderMessages(found ? found.messages : []);
        renderConversations(listEl);
      });
    });
  }

  function renderMessages(msgs) {
    const feed = document.getElementById('chat-messages');
    const chips = document.getElementById('chat-suggestions');
    if (!feed) return;

    if (!msgs.length) {
      feed.innerHTML =
        '<p class="text-sm text-muted">Posez une question sur la pluie, la tenue ou la semaine à venir (5 messages gratuits par jour, puis 15 coins).</p>';
      if (chips) chips.classList.remove('hidden');
      return;
    }
    if (chips) chips.classList.add('hidden');

    feed.innerHTML = '';
    msgs.forEach((m) => {
      const bubble = document.createElement('div');
      bubble.className = `chat-bubble ${m.role === 'user' ? 'chat-bubble--user' : 'chat-bubble--assistant'}`;
      bubble.textContent = m.content;
      feed.appendChild(bubble);
    });
    feed.scrollTop = feed.scrollHeight;
  }

  function refreshComposerState() {
    const inputEl = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send');
    const coins = getCoinsBalance();
    const blocked = isQuotaDepleted && (!paidCoinModeUnlocked || coins < CHAT_COIN_COST);

    if (inputEl) inputEl.disabled = blocked;
    if (sendBtn) sendBtn.disabled = blocked;
  }

  function updateQuotaUi(quota) {
    if (quota !== null && quota !== undefined) {
      lastQuota = { ...(lastQuota || {}), ...quota };
    }
    const activeQuota = lastQuota;
    const quotaEl = document.getElementById('chat-quota');
    const upgradeBanner = document.getElementById('chat-upgrade');
    const upgradeMsg = document.getElementById('chat-upgrade-msg');
    const unlockBtn = document.getElementById('chat-paywall-unlock-btn');
    const earnLink = document.getElementById('chat-earn-coins-link');

    const isUnlimited = activeQuota && (activeQuota.plan === 'PREMIUM' || activeQuota.plan === 'ADMIN');
    const coins = getCoinsBalance();
    const limit = Number(activeQuota?.limit || DAILY_FREE_LIMIT);
    const used = Math.max(0, Number(activeQuota?.used ?? 0));
    const remaining = isUnlimited ? 999 : Math.max(0, limit - used);

    if (isUnlimited) {
      isQuotaDepleted = false;
      if (quotaEl) quotaEl.textContent = `${tr('chat.unlimited', 'Messages illimités')} | ${coins} coins`;
    } else {
      isQuotaDepleted = remaining <= 0;
      if (quotaEl) {
        quotaEl.textContent = `${remaining}/${limit} gratuits | ${coins} coins`;
      }
    }

    const showPaywall = !isUnlimited && isQuotaDepleted && (!paidCoinModeUnlocked || coins < CHAT_COIN_COST);
    if (upgradeBanner) {
      upgradeBanner.classList.toggle('hidden', !showPaywall);
      if (showPaywall) {
        const canAfford = coins >= CHAT_COIN_COST;
        if (upgradeMsg) {
          upgradeMsg.textContent = canAfford
            ? `Limite atteinte (${limit}/${limit}). Continuer avec ${CHAT_COIN_COST} coins ?`
            : `Limite atteinte (${limit}/${limit}). Solde insuffisant (${coins}/${CHAT_COIN_COST} coins).`;
        }
        if (unlockBtn) {
          unlockBtn.disabled = !canAfford;
          unlockBtn.classList.toggle('hidden', !canAfford);
        }
        if (earnLink) {
          earnLink.classList.toggle('btn-primary', !canAfford);
          earnLink.classList.toggle('btn-secondary', canAfford);
        }
      }
    }
    refreshComposerState();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (!window.auth.requireAuth()) return;
    window.initNavbar('chat');
    window.initFooter();
    window.weatherBg.init('clouds');

    const convListEl = document.getElementById('chat-conversations');
    const form = document.getElementById('chat-form');
    const input = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send');
    const unlockBtn = document.getElementById('chat-paywall-unlock-btn');
    const newBtn = document.getElementById('chat-new-btn');
    const city = window.storage.get('last_city', 'Nairobi');

    updateQuotaUi(null);

    try {
      const qData = await window.api.get('/api/chat/quota');
      conversations = qData.conversations || [];
      if (window.coins && qData.kgc_coins !== undefined) {
        window.coins.setBalanceLocal(qData.kgc_coins, '');
      }
      updateQuotaUi(qData);
      if (conversations.length) {
        activeConversationId = conversations[0].id;
        renderMessages(conversations[0].messages || []);
      } else {
        renderMessages([]);
      }
      renderConversations(convListEl);
    } catch (err) {
      window.toast.error(err.message || 'Connexion impossible, vérifiez le serveur');
    }

    if (unlockBtn) {
      unlockBtn.addEventListener('click', () => {
        if (getCoinsBalance() < CHAT_COIN_COST) {
          window.toast.error('Solde insuffisant — rendez-vous sur Récompenses.');
          return;
        }
        paidCoinModeUnlocked = true;
        updateQuotaUi(null);
        if (input) input.focus();
      });
    }

    async function sendPrompt(text) {
      const clean = text.trim();
      if (!clean || isSending) return;

      const coins = getCoinsBalance();
      if (isQuotaDepleted && (!paidCoinModeUnlocked || coins < CHAT_COIN_COST)) {
        updateQuotaUi(null);
        window.toast.info(`Limite atteinte (${DAILY_FREE_LIMIT}/${DAILY_FREE_LIMIT}). Débloquez avec ${CHAT_COIN_COST} coins.`);
        return;
      }

      isSending = true;

      const feed = document.getElementById('chat-messages');
      const chips = document.getElementById('chat-suggestions');
      if (chips) chips.classList.add('hidden');
      if (feed && feed.querySelector('p.text-muted') && !feed.querySelector('.chat-bubble')) {
        feed.innerHTML = '';
      }

      if (feed) {
        const userBubble = document.createElement('div');
        userBubble.className = 'chat-bubble chat-bubble--user';
        userBubble.textContent = clean;
        feed.appendChild(userBubble);
      }

      const typingBubble = document.createElement('div');
      typingBubble.className = 'chat-bubble chat-bubble--assistant';
      typingBubble.innerHTML =
        '<div class="typing-indicator" aria-label="Rédaction en cours"><span></span><span></span><span></span></div>';
      if (feed) {
        feed.appendChild(typingBubble);
        feed.scrollTop = feed.scrollHeight;
      }

      if (input) input.value = '';
      if (sendBtn) sendBtn.disabled = true;

      try {
        const result = await window.api.post(
          '/api/chat/send',
          {
            message: clean,
            city,
            conversation_id: activeConversationId,
            language: window.i18n ? window.i18n.getLang() : 'fr',
            pay_with_coins: isQuotaDepleted && paidCoinModeUnlocked,
          },
          { skipAuthRedirect: true }
        );
        activeConversationId = result.conversation_id;
        typingBubble.textContent = result.reply || 'Réponse reçue.';
        if (feed) feed.scrollTop = feed.scrollHeight;

        if (window.coins && result.kgc_coins !== undefined) {
          window.coins.setBalanceLocal(result.kgc_coins, result.coins_spent > 0 ? 'Chat KGCAI' : '');
        }
        updateQuotaUi({
          ...(result.quota || {}),
          coins: result.coins,
          kgc_coins: result.kgc_coins,
        });
      } catch (err) {
        if (err?.status === 402) {
          paidCoinModeUnlocked = false;
          isQuotaDepleted = true;
          typingBubble.textContent = err.message || `Limite atteinte (${DAILY_FREE_LIMIT}/${DAILY_FREE_LIMIT}). Continuer avec ${CHAT_COIN_COST} coins ?`;
          updateQuotaUi({
            used: DAILY_FREE_LIMIT,
            remaining: 0,
            coins: err.coins ?? getCoinsBalance(),
            kgc_coins: err.kgc_coins ?? getCoinsBalance(),
          });
        } else {
          typingBubble.textContent = err.message || tr('err.network', 'Connexion impossible, vérifiez le serveur');
          refreshComposerState();
        }
      } finally {
        isSending = false;
      }
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        sendPrompt(input.value);
      });
    }

    if (newBtn) {
      newBtn.addEventListener('click', () => {
        activeConversationId = null;
        renderMessages([]);
        renderConversations(convListEl);
      });
    }

    document.querySelectorAll('[data-chat-chip]').forEach((chip) => {
      chip.addEventListener('click', () => sendPrompt(chip.textContent));
    });

    document.addEventListener('lang:change', () => updateQuotaUi(lastQuota));
    document.addEventListener('coins:change', () => updateQuotaUi(null));
  });
})();
