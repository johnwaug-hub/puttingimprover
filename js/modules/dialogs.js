/**
 * In-app dialogs that replace the browser's native prompt(): a text-input dialog and a
 * choice dialog. Native prompt() is blocked in embedded browsers and unreliable in the
 * Android wrapper, and it can't be styled. Both return Promises and resolve to null when
 * the user cancels (Cancel button, overlay click or Escape).
 *
 * All text is escaped; callers may pass user-controlled strings safely.
 */

export function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let dialogSeq = 0;

/**
 * Mount a dialog and wire dismissal. `build(close)` receives the container element and a
 * close(value) function and attaches its own button handlers. Resolves with the value.
 */
function openDialog({ icon = 'ℹ️', title, message, bodyHtml = '', footerHtml = '', build, initialFocus }) {
    return new Promise((resolve) => {
        const id = `pi-dialog-${++dialogSeq}`;
        const previouslyFocused = document.activeElement;
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay pi-dialog-overlay';
        overlay.innerHTML = `
            <div class="modal-container pi-dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-title" tabindex="-1">
                <div class="pi-confirm-icon-wrap info"><span>${icon}</span></div>
                <div class="pi-confirm-body">
                    <h2 class="pi-confirm-title" id="${id}-title">${escapeHtml(title)}</h2>
                    ${message ? `<p class="pi-confirm-message">${escapeHtml(message).replace(/\n/g, '<br>')}</p>` : ''}
                    ${bodyHtml}
                </div>
                ${footerHtml ? `<div class="pi-confirm-footer">${footerHtml}</div>` : ''}
            </div>`;
        document.body.appendChild(overlay);
        const container = overlay.querySelector('.pi-dialog');

        let done = false;
        const onKey = (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); close(null); }
        };
        function close(value) {
            if (done) return;
            done = true;
            document.removeEventListener('keydown', onKey, true);
            overlay.remove();
            try { previouslyFocused?.focus?.(); } catch (_) { /* element may be gone */ }
            resolve(value);
        }
        document.addEventListener('keydown', onKey, true);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(null); });

        build(container, close);
        (initialFocus ? container.querySelector(initialFocus) : null)?.focus?.() || container.focus();
    });
}

/**
 * Ask for a line of text.
 * @param {Object} o
 * @param {string} o.title
 * @param {string} [o.message]
 * @param {string} [o.label]         visible label above the field
 * @param {string} [o.placeholder]
 * @param {string} [o.defaultValue]
 * @param {string} [o.confirmText]
 * @param {string} [o.cancelText]
 * @param {string} [o.inputType]     'text' | 'url' | 'number' ...
 * @param {(value:string)=>string} [o.validate]  return an error message, or '' when OK
 * @returns {Promise<string|null>} trimmed text, or null when cancelled
 */
export function showInputModal({
    title, message = '', label = '', placeholder = '', defaultValue = '',
    confirmText = 'Save', cancelText = 'Cancel', inputType = 'text', validate = null, icon = '✏️'
}) {
    return openDialog({
        icon, title, message,
        bodyHtml: `
            <div class="pi-dialog-field">
                ${label ? `<label class="pi-dialog-label" for="piDialogInput">${escapeHtml(label)}</label>` : ''}
                <input id="piDialogInput" class="pi-dialog-input" type="${escapeHtml(inputType)}" value="${escapeHtml(defaultValue)}"
                       placeholder="${escapeHtml(placeholder)}" autocomplete="off" ${label ? '' : `aria-label="${escapeHtml(title)}"`}>
                <p class="pi-dialog-error" id="piDialogError" role="alert" hidden></p>
            </div>`,
        footerHtml: `
            <button type="button" class="btn btn-secondary" data-act="cancel">${escapeHtml(cancelText)}</button>
            <button type="button" class="btn btn-primary" data-act="ok">${escapeHtml(confirmText)}</button>`,
        initialFocus: '#piDialogInput',
        build(el, close) {
            const input = el.querySelector('#piDialogInput');
            const err = el.querySelector('#piDialogError');
            const submit = () => {
                const value = input.value.trim();
                const problem = validate ? validate(value) : '';
                if (problem) {
                    err.textContent = problem;
                    err.hidden = false;
                    input.setAttribute('aria-invalid', 'true');
                    input.focus();
                    return;
                }
                close(value);
            };
            el.querySelector('[data-act="ok"]').addEventListener('click', submit);
            el.querySelector('[data-act="cancel"]').addEventListener('click', () => close(null));
            input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
            input.addEventListener('input', () => { err.hidden = true; input.removeAttribute('aria-invalid'); });
            input.select?.();
        }
    });
}

/**
 * Pick one of a few options.
 * @param {Object} o
 * @param {string} o.title
 * @param {string} [o.message]
 * @param {{value:any,label:string,sub?:string}[]} o.choices
 * @param {boolean} [o.allowCancel]   show a Cancel button (Escape / overlay always cancel)
 * @param {string} [o.cancelText]
 * @returns {Promise<any|null>} the chosen value, or null when cancelled
 */
export function showChoiceModal({ title, message = '', choices, allowCancel = true, cancelText = 'Cancel', icon = '👆' }) {
    return openDialog({
        icon, title, message,
        bodyHtml: `
            <div class="pi-choice-row" role="group" aria-label="${escapeHtml(title)}">
                ${choices.map((c, i) => `
                    <button type="button" class="pi-choice-btn" data-i="${i}">
                        <span class="pi-choice-label">${escapeHtml(c.label)}</span>
                        ${c.sub ? `<span class="pi-choice-sub">${escapeHtml(c.sub)}</span>` : ''}
                    </button>`).join('')}
            </div>`,
        footerHtml: allowCancel ? `<button type="button" class="btn btn-secondary" data-act="cancel">${escapeHtml(cancelText)}</button>` : '',
        initialFocus: '.pi-choice-btn',
        build(el, close) {
            el.querySelectorAll('.pi-choice-btn').forEach(btn => {
                btn.addEventListener('click', () => close(choices[Number(btn.dataset.i)].value));
            });
            el.querySelector('[data-act="cancel"]')?.addEventListener('click', () => close(null));
        }
    });
}
