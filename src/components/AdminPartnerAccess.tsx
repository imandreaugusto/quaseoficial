import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  LoaderCircle,
  Power,
  RefreshCw,
  ShieldCheck,
  UserRound
} from 'lucide-react';
import type { PartnerType } from '../types';
import {
  fetchAdminPartnerAccess,
  saveAdminPartnerAccess,
  updateAdminPartnerAccess,
  type PartnerAccessRecord
} from '../utils/supabaseClient';

export const AdminPartnerAccess = () => {
  const [partners, setPartners] = useState<PartnerAccessRecord[]>([]);
  const [email, setEmail] = useState('');
  const [partnerType, setPartnerType] = useState<PartnerType>('student');
  const [isLoading, setIsLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadPartners = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setPartners(await fetchAdminPartnerAccess());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os parceiros.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadPartners();
  }, []);

  const handleAddPartner = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingKey('new');
    setError(null);
    setMessage(null);
    try {
      const partner = await saveAdminPartnerAccess(email.trim().toLowerCase(), partnerType);
      setPartners((current) => [
        partner,
        ...current.filter((item) => item.email !== partner.email)
      ]);
      setEmail('');
      setMessage('Acesso liberado. Ele continuará ativo até você desativá-lo.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível liberar o acesso.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleTogglePartner = async (partner: PartnerAccessRecord) => {
    const enabled = !partner.enabled;
    if (!enabled && !window.confirm(`Desativar o acesso de ${partner.email}?`)) return;

    setSavingKey(partner.email);
    setError(null);
    setMessage(null);
    try {
      const updatedPartner = await updateAdminPartnerAccess(partner.email, { enabled });
      setPartners((current) => current.map((item) =>
        item.email === updatedPartner.email ? updatedPartner : item
      ));
      setMessage(enabled
        ? `Acesso reativado para ${partner.email}.`
        : `Acesso desativado para ${partner.email}.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Não foi possível atualizar o acesso.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleChangePartnerType = async (partner: PartnerAccessRecord, nextType: PartnerType) => {
    if (partner.partner_type === nextType) return;
    setSavingKey(partner.email);
    setError(null);
    setMessage(null);
    try {
      const updatedPartner = await updateAdminPartnerAccess(partner.email, { partner_type: nextType });
      setPartners((current) => current.map((item) =>
        item.email === updatedPartner.email ? updatedPartner : item
      ));
      setMessage(`Tipo atualizado para ${partner.email}.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Não foi possível atualizar o tipo.');
    } finally {
      setSavingKey(null);
    }
  };

  const activeCount = partners.filter((partner) => partner.enabled).length;

  return (
    <section className="space-y-5">
      <header className="rounded-3xl border border-sky-400/20 bg-gradient-to-br from-sky-950/60 via-slate-950/70 to-violet-950/40 p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
            <ShieldCheck size={21} />
          </div>
          <div>
            <h2 className="text-lg font-black text-white">Professores e Alunos</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/65">
              Libere o acesso com o e-mail usado no Google. Ele não vence nem renova mensalmente; só você pode desativá-lo.
            </p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">Acessos ativos</div>
            <div className="mt-1 text-2xl font-black text-emerald-200">{activeCount}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">Cadastrados</div>
            <div className="mt-1 text-2xl font-black text-white">{partners.length}</div>
          </div>
        </div>
      </header>

      <form
        onSubmit={handleAddPartner}
        className="rounded-3xl border border-white/10 bg-slate-950/45 p-4 sm:p-5"
      >
        <h3 className="text-sm font-extrabold text-white">Liberar um novo acesso</h3>
        <p className="mt-1 text-xs text-white/55">
          A pessoa deve entrar com a mesma conta Google cadastrada aqui.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
          <label className="sr-only" htmlFor="partner-access-email">E-mail do parceiro</label>
          <input
            id="partner-access-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="email@gmail.com"
            className="min-w-0 rounded-xl border border-white/15 bg-black/30 px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-sky-300/60"
          />
          <label className="sr-only" htmlFor="partner-access-type">Tipo de parceiro</label>
          <select
            id="partner-access-type"
            value={partnerType}
            onChange={(event) => setPartnerType(event.target.value as PartnerType)}
            className="rounded-xl border border-white/15 bg-slate-900 px-3.5 py-3 text-sm text-white outline-none focus:border-sky-300/60"
          >
            <option value="student">Aluno</option>
            <option value="teacher">Professor</option>
          </select>
          <button
            type="submit"
            disabled={savingKey === 'new'}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-300 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-sky-200 disabled:cursor-wait disabled:opacity-60"
          >
            {savingKey === 'new' ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            Liberar acesso
          </button>
        </div>
      </form>

      {(error || message) && (
        <div
          role={error ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-3 text-sm ${
            error
              ? 'border-red-400/30 bg-red-500/10 text-red-100'
              : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
          }`}
        >
          {error || message}
        </div>
      )}

      <div className="rounded-3xl border border-white/10 bg-slate-950/35 p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-white">Acessos cadastrados</h3>
            <p className="mt-1 text-xs text-white/50">Desativar bloqueia o acesso de parceria sem excluir o cadastro.</p>
          </div>
          <button
            type="button"
            onClick={() => void loadPartners()}
            disabled={isLoading}
            aria-label="Atualizar lista de parceiros"
            className="rounded-xl border border-white/10 p-2 text-white/65 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            {isLoading ? <LoaderCircle size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          </button>
        </div>

        {isLoading && partners.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-white/55">
            <LoaderCircle size={17} className="animate-spin" />
            Carregando parceiros...
          </div>
        ) : partners.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 px-4 py-9 text-center text-sm text-white/50">
            Nenhum professor ou aluno parceiro cadastrado ainda.
          </div>
        ) : (
          <div className="space-y-2.5">
            {partners.map((partner) => {
              const isSaving = savingKey === partner.email;
              const Icon = partner.partner_type === 'teacher' ? GraduationCap : UserRound;
              return (
                <article
                  key={partner.email}
                  className={`flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                    partner.enabled
                      ? 'border-emerald-400/15 bg-emerald-950/10'
                      : 'border-white/10 bg-black/20 opacity-75'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      partner.enabled ? 'bg-emerald-400/10 text-emerald-200' : 'bg-white/5 text-white/50'
                    }`}>
                      <Icon size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{partner.email}</p>
                      <p className={`mt-0.5 text-[11px] font-semibold ${
                        partner.enabled ? 'text-emerald-200/80' : 'text-white/45'
                      }`}>
                        {partner.enabled ? 'Acesso ativo' : 'Acesso desativado'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="sr-only" htmlFor={`partner-type-${partner.email}`}>Tipo de parceiro</label>
                    <select
                      id={`partner-type-${partner.email}`}
                      value={partner.partner_type}
                      disabled={isSaving}
                      onChange={(event) => void handleChangePartnerType(partner, event.target.value as PartnerType)}
                      className="min-w-28 rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-sky-300/50 disabled:opacity-50"
                    >
                      <option value="student">Aluno</option>
                      <option value="teacher">Professor</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleTogglePartner(partner)}
                      disabled={isSaving}
                      aria-pressed={partner.enabled}
                      className={`inline-flex min-w-32 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-wait disabled:opacity-50 ${
                        partner.enabled
                          ? 'border-red-400/25 bg-red-500/10 text-red-100 hover:bg-red-500/20'
                          : 'border-emerald-400/25 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20'
                      }`}
                    >
                      {isSaving ? <LoaderCircle size={14} className="animate-spin" /> : <Power size={14} />}
                      {partner.enabled ? 'Desativar' : 'Reativar'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
