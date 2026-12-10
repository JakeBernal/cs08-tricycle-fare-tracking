// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { createLocationLoader, createLocationSelection, matchLocations } from './local-locations.js';
export function initializeLocationAutocomplete(form, { load = createLocationLoader(), doc = document } = {}) {
    const directoryStatus = doc.getElementById('local-directory-status');
    let places = [], available = false;
    const controls = ['origin', 'destination'].map(id => {
        const input = form.elements[id], container = input.closest('.field');
        const selection = createLocationSelection();
        const list = doc.createElement('ul');
        list.id = id + '-suggestions'; list.className = 'location-suggestions'; list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', (id === 'origin' ? 'Starting point' : 'Destination') + ' local directory suggestions');
        list.hidden = true; container.append(list); container.classList.add('location-field');
        input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-controls', list.id); input.setAttribute('aria-expanded', 'false');
        let options = [], active = -1, selecting = false;
        function close() {
            list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
        }
        function choose(place) {
            if (input.disabled) return;
            selecting = true;
            input.value = selection.select(place);
            // Notify the unchanged calculator invalidation workflow, without creating another search.
            input.dispatchEvent(new Event('input', { bubbles: true }));
            selecting = false; input.focus(); close();
            directoryStatus.textContent = place.name + ' selected from the local directory. Location and route still require calculation.';
        }
        function highlight(index) {
            active = index;
            [...list.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === active)));
            const option = list.children[active];
            input.setAttribute('aria-activedescendant', option.id);
            option.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
        function render() {
            close(); list.replaceChildren();
            if (!available || input.disabled) return;
            options = matchLocations(places, input.value);
            for (const [index, place] of options.entries()) {
                const option = doc.createElement('li');
                option.id = id + '-suggestion-' + index; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false');
                const name = doc.createElement('strong'), context = doc.createElement('span');
                name.textContent = place.name;
                context.textContent = place.municipality + ', ' + place.province + ' \u00b7 ' + place.category;
                option.append(name, context);
                // Preserve input focus for mouse selection; touch retains normal scrolling.
                option.addEventListener('pointerdown', event => { if (event.pointerType !== 'touch' && event.button === 0) event.preventDefault(); });
                option.addEventListener('click', () => choose(place)); list.append(option);
            }
            if (options.length) { list.hidden = false; input.setAttribute('aria-expanded', 'true'); }
            if (doc.activeElement === input && input.value.trim().length >= 2) directoryStatus.textContent = options.length ? options.length + ' local suggestions. Use Up or Down and Enter to select, or keep your own text.' : 'No local matches. You can enter any location manually.';
        }
        input.addEventListener('input', () => { if (!selecting) { selection.invalidate(); render(); } });
        input.addEventListener('change', () => { if (selection.selected && input.value !== selection.selected.searchQuery) selection.invalidate(); });
        input.addEventListener('focus', render);
        input.addEventListener('keydown', event => {
            if (event.isComposing || input.disabled) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                if (list.hidden) render();
                if (!options.length || list.hidden) return;
                event.preventDefault(); highlight((active + (event.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + options.length) % options.length);
            } else if (event.key === 'Enter' && !list.hidden && active >= 0) {
                event.preventDefault(); event.stopPropagation(); choose(options[active]);
            } else if (event.key === 'Escape' && !list.hidden) {
                event.preventDefault(); event.stopPropagation(); close();
            } else if (event.key === 'Tab' || event.key === 'Enter') close();
        });
        doc.addEventListener('pointerdown', event => { if (!container.contains(event.target)) close(); });
        doc.addEventListener('focusin', event => { if (event.target !== doc.body && !container.contains(event.target)) close(); });
        return { close, render, selection, input };
    });
    form.addEventListener('reset', () => {
        controls.forEach(control => { control.selection.invalidate(); control.close(); });
        directoryStatus.textContent = available ? 'Local directory ready. You can also enter any location manually.' : directoryStatus.textContent;
    });
    form.addEventListener('submit', () => controls.forEach(control => control.close()));
    const ready = load().then(data => {
        places = data; available = true;
        directoryStatus.textContent = 'Local directory ready. Type at least two characters for suggestions.';
        controls.filter(control => control.input === doc.activeElement).forEach(control => control.render());
    }).catch(() => { directoryStatus.textContent = 'Local directory unavailable. Enter any location manually; calculations still work.'; });
    return { ready, controls };
}
