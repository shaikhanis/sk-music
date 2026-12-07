import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Clapperboard, Disc3, ListMusic, MicVocal, Music2, Search, Sparkles, X } from 'lucide-react';
import { engine } from '../../services/engine.js';
import { libraryActions } from '../../features/library/librarySlice.js';
import { uiActions } from '../../features/ui/uiSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';

const TYPE_ICON = { track: Music2, artist: MicVocal, movie: Clapperboard, album: Disc3, playlist: ListMusic, query: Search };
const ROUTE = { artist: '/artist/', movie: '/movie/', album: '/album/', playlist: '/playlist/' };
export const POPULAR_SEARCHES = ['Arijit Singh', 'Songs from Aashiqui 2', '90s Bollywood hits', 'Old Kishore Kumar hits', 'KK sad songs', 'English workout music'];

/**
 * Global search combobox with instant suggestions (WAI-ARIA combobox pattern).
 * Enter searches; choosing a suggestion opens it (or plays it, for a song).
 */
export function CommandBar({ autoFocus = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const recent = useSelector((s) => s.library.recentSearches);
  const { playList } = useTrackActions();
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);
  const rootRef = useRef(null);
  const listId = useId();

  // Keep the field in step with /search?q=… (adjusting state during render, not in an effect).
  const urlQuery = location.pathname === '/search' ? new URLSearchParams(location.search).get('q') ?? '' : null;
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery);
    if (urlQuery !== null) setValue(urlQuery);
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const options = useMemo(() => {
    const q = value.trim();
    if (!q) {
      const list = recent.length ? recent : POPULAR_SEARCHES;
      return list.slice(0, 6).map((label) => ({ type: 'query', id: label, label, sublabel: recent.length ? 'Recent search' : 'Popular' }));
    }
    return [...engine.suggest(q, 7), { type: 'query', id: q, label: `Search for “${q}”`, sublabel: 'All results', query: q }];
  }, [value, recent]);

  const submit = (query) => {
    const q = query.trim();
    if (!q) return;
    dispatch(libraryActions.addRecentSearch(q));
    setOpen(false);
    inputRef.current?.blur();
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const choose = (option) => {
    if (option.type === 'query') return submit(option.query ?? option.label);
    setOpen(false);
    setValue('');
    if (option.type === 'track') {
      playList([option.id, ...engine.recommend.similarTracks(option.id, 14)], 0, { type: 'search', id: option.id, label: `${option.label} and similar songs` });
      return undefined;
    }
    navigate(`${ROUTE[option.type]}${option.id}`);
    return undefined;
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && active >= 0 && options[active]) choose(options[active]);
      else submit(value);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="sk-command" ref={rootRef} onBlur={(e) => !rootRef.current?.contains(e.relatedTarget) && setOpen(false)}>
      <Search className="sk-command__icon" size={18} aria-hidden="true" />
      <input
        ref={inputRef}
        className="sk-command__input"
        type="search"
        role="combobox"
        aria-label="Search songs, singers, films, moods"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        placeholder="Search songs, singers, films, moods…"
        value={value}
        autoFocus={autoFocus}
        maxLength={200}
        onChange={(e) => {
          setValue(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {value && (
        <button type="button" className="sk-command__clear" aria-label="Clear search" onClick={() => { setValue(''); inputRef.current?.focus(); }}>
          <X size={16} aria-hidden="true" />
        </button>
      )}
      <kbd className="sk-command__kbd" aria-hidden="true">/</kbd>
      {open && options.length > 0 && (
        <ul className="sk-command__list" role="listbox" id={listId} aria-label="Suggestions">
          {options.map((option, i) => {
            const Icon = TYPE_ICON[option.type] ?? Search;
            return (
              <li
                key={`${option.type}-${option.id}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`sk-command__option ${i === active ? 'is-active' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option)}
              >
                <span className="sk-command__option-icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <span className="sk-command__option-text">
                  <span className="sk-truncate">{option.label}</span>
                  <span className="sk-command__option-sub sk-truncate">{option.type === 'track' ? `Song · ${option.sublabel}` : option.sublabel}</span>
                </span>
              </li>
            );
          })}
          <li role="presentation" className="sk-command__ask">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(false); dispatch(uiActions.setAssistantOpen(true)); }}>
              <Sparkles size={15} aria-hidden="true" /> Or just tell SK what you feel like hearing
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
