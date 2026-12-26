import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export default function App() {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('login')
  const [nominations, setNominations] = useState([])
  const [candidates, setCandidates] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState(null)
  const [results, setResults] = useState([])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase) return
    loadNominations()
  }, [session])

  async function loadNominations() {
    const { data, error } = await supabase.from('nominations').select('*').order('created_at')
    if (error) { setMessage(error.message); return }
    setNominations(data || [])
    const { data: people, error: peopleError } = await supabase.from('candidates').select('*')
    if (peopleError) { setMessage(peopleError.message); return }
    const grouped = {}
    for (const person of people || []) (grouped[person.nomination_id] ||= []).push(person)
    setCandidates(grouped)
    if (session?.user) {
      const { data: p } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
      setProfile(p)
    }
  }

  async function authenticate(e) {
    e.preventDefault(); setBusy(true); setMessage('')
    const result = mode === 'signup'
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    setMessage(result.error ? result.error.message : mode === 'signup' ? 'Проверь почту для подтверждения регистрации.' : 'Вход выполнен.')
  }

  async function vote(nominationId, candidateId) {
    if (!session) { setMessage('Сначала войди в аккаунт.'); return }
    setBusy(true); setMessage('')
    const { error } = await supabase.rpc('cast_vote', {
      p_nomination_id: nominationId,
      p_candidate_id: candidateId
    })
    setBusy(false)
    setMessage(error ? error.message : 'Голос принят! Спасибо за участие.')
  }

  async function signOut() {
    await supabase.auth.signOut()
    setProfile(null)
    setMessage('Ты вышел из аккаунта.')
  }

  async function loadResults() {
    const { data, error } = await supabase.from('vote_results').select('*')
    if (error) setMessage(error.message)
    else setResults(data || [])
  }

  if (!supabase) return <main className="shell"><header><p className="eyebrow">ПРОЕКТ ГОЛОСОВАНИЯ</p><h1>𝓑𝓘𝓖 𝓓𝓘𝓒𝓚<br/>𝓔𝓝𝓔𝓡𝓖𝓨 𝓕𝓔𝓢𝓣</h1></header><section className="panel"><h2>Подключение ещё не настроено</h2><p>В Vercel добавь переменные окружения:</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code><p>Затем заново опубликуй проект.</p></section></main>

  return <main className="shell">
    <header>
      <p className="eyebrow">ЦЕРЕМОНИЯ НАГРАЖДЕНИЯ</p>
      <h1>𝓑𝓘𝓖 𝓓𝓘𝓒𝓚<br/>𝓔𝓝𝓔𝓡𝓖𝓨 𝓕𝓔𝓢𝓣</h1>
      <p className="sub">Голосование открыто. Решает народ.</p>
    </header>

    {!session ? <section className="panel auth">
      <h2>{mode === 'signup' ? 'Создать аккаунт' : 'Войти'}</h2>
      <form onSubmit={authenticate}>
        <input type="email" placeholder="Электронная почта" value={email} onChange={e=>setEmail(e.target.value)} required />
        <input type="password" placeholder="Пароль (не менее 6 символов)" value={password} onChange={e=>setPassword(e.target.value)} minLength="6" required />
        <button disabled={busy}>{busy ? 'Подожди…' : mode === 'signup' ? 'Зарегистрироваться' : 'Войти'}</button>
      </form>
      <button className="link" onClick={()=>setMode(mode === 'signup' ? 'login' : 'signup')}>{mode === 'signup' ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться'}</button>
    </section> : <div className="account panel">
      <span>Вошли как {session.user.email}</span><button className="secondary" onClick={signOut}>Выйти</button>
    </div>}

    {message && <div className="notice">{message}</div>}

    <section className="nominations">
      <div className="section-title"><p className="eyebrow">НОМИНАЦИИ</p><h2>Выбирай победителей</h2></div>
      {nominations.length === 0 && <p className="muted">Номинаций пока нет. Проверь, выполнен ли SQL-файл в Supabase.</p>}
      {nominations.map(n => <article className="panel nomination" key={n.id}>
        <div className="nom-head"><h3>{n.title}</h3><span className={n.is_open ? 'open' : 'closed'}>{n.is_open ? 'ГОЛОСОВАНИЕ ОТКРЫТО' : 'ЗАКРЫТО'}</span></div>
        {(candidates[n.id] || []).length === 0 ? <p className="muted">Организатор ещё не добавил кандидатов.</p> :
          (candidates[n.id] || []).map(c => <div className="candidate" key={c.id}><span>{c.name}</span><button disabled={busy || !n.is_open || !session} onClick={()=>vote(n.id,c.id)}>Голосовать</button></div>)}
      </article>)}
    </section>

    {profile?.role === 'admin' && <section className="panel"><h2>Панель организатора</h2><button onClick={loadResults}>Показать результаты</button>{results.map((r,i)=><p key={i}>{r.nomination_title} — {r.candidate_name}: <b>{r.votes}</b></p>)}</section>}
    <footer>BIG DICK ENERGY FEST · Голосуй честно</footer>
  </main>
}
