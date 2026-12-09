import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, RefreshCw, Search, Wrench, X } from "lucide-react";
import { toast } from "react-toastify";
import { useMonitors } from "../hooks/useMonitors";
import { useNow } from "../hooks/useNow";
import { monitorsApi } from "../api/monitors";
import { MonitorRow } from "../components/monitors/MonitorRow";
import { MonitorCard } from "../components/monitors/MonitorCard";
import { MobileHeader } from "../components/layout/MobileHeader";
import { MonitorForm } from "../components/monitors/MonitorForm";
import { MonitorModals } from "../components/monitors/MonitorModals";
import { MaintenanceModal } from "../components/monitors/MaintenanceModal";
import { StatusBanner } from "../components/monitors/StatusBanner";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { timeAgo } from "../lib/format";
import {
  bySeverity,
  countByStatus,
  matchesQuery,
  statusOf,
} from "../lib/monitors";
import logo from "../assets/brand/pingou-simbolo.svg";
import logoInvertido from "../assets/brand/pingou-simbolo-invertido.svg";
import { ThemedImage } from "../components/ui/ThemedImage";

const FILTERS = [
  { key: "all", label: "Todos", match: () => true },
  { key: "down", label: "Fora do ar", match: (s) => s === "DOWN" },
  { key: "up", label: "No ar", match: (s) => s === "UP" },
  {
    key: "maintenance",
    label: "Em manutenção",
    match: (s) => s === "MAINTENANCE",
  },
  { key: "paused", label: "Pausados", match: (s) => s === "PAUSED" },
];

export function Dashboard() {
  const { monitors, loading, error, refetch, isFetching, updatedAt } =
    useMonitors();
  const now = useNow(1000);
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("all");
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const setQuery = (value) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set("q", value);
        else next.delete("q");
        return next;
      },
      { replace: true },
    );
  const [actionError, setActionError] = useState(null);

  const counts = useMemo(() => countByStatus(monitors), [monitors]);
  const sorted = useMemo(() => [...monitors].sort(bySeverity), [monitors]);

  const filterCount = (f) =>
    monitors.filter((m) => f.match(statusOf(m))).length;
  // "Todos" sempre aparece; os demais só se houver monitor no filtro
  const shownFilters = FILTERS.filter(
    (f) => f.key === "all" || filterCount(f) > 0,
  );
  // se o filtro ativo sumiu (ex.: último monitor fora do ar voltou), cai em "Todos"
  const active = shownFilters.find((f) => f.key === filter) ?? FILTERS[0];
  const searching = query.trim() !== "";
  const visible = sorted.filter(
    (m) => active.match(statusOf(m)) && matchesQuery(m, query),
  );
  const emptyMessage = searching ? (
    <>
      Nenhum monitor encontrado para “{query.trim()}”.{" "}
      <button
        type="button"
        onClick={() => setQuery("")}
        className="text-pg-link underline hover:no-underline focus-visible:outline-2 focus-visible:outline focus-visible:outline-pg-ciano"
      >
        Limpar busca
      </button>
    </>
  ) : (
    "Nenhum monitor neste filtro."
  );

  const openEdit = (m) => {
    setSelected(m);
    setModal("edit");
  };
  const openDelete = (m) => {
    setSelected(m);
    setModal("delete");
  };
  // manutenção: do topo (nenhum marcado) ou do menu da linha (o monitor marcado)
  const openSchedule = (m) => {
    setSelected(m ?? null);
    setModal("maintenance");
  };
  const closeModal = () => {
    setModal(null);
    setSelected(null);
  };

  const run = async (fn) => {
    setSaving(true);
    try {
      await fn();
      await refetch();
      closeModal();
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = (data) =>
    run(async () => {
      await monitorsApi.create(data);
      toast.success("Monitor criado");
    });

  // pausar abre o modal do motivo; retomar é direto
  const handleToggle = async (m) => {
    setActionError(null);
    if (m.enabled) {
      setSelected(m);
      setModal("pause");
      return;
    }
    try {
      await monitorsApi.update(m.id, { enabled: true });
      toast.success("Monitor retomado");
      await refetch();
    } catch (e) {
      setActionError(e.message);
    }
  };

  const refreshButton = (
    <button
      type="button"
      onClick={refetch}
      disabled={isFetching}
      aria-label="Atualizar lista de monitores"
      aria-busy={isFetching}
      className={`flex items-center justify-center w-11 h-11 rounded-pg-control border border-pg-linha bg-pg-superficie transition-colors ${
        isFetching ? "opacity-50 cursor-not-allowed" : "hover:bg-pg-hover"
      }`}
    >
      <RefreshCw
        size={16}
        aria-hidden="true"
        className={isFetching ? "animate-spin motion-reduce:animate-none" : ""}
      />
    </button>
  );

  return (
    <div className="max-w-[1680px]">
      <MobileHeader
        title="Monitores"
        subtitle={updatedAt && `Atualizado ${timeAgo(updatedAt, now)}`}
        actions={
          <>
            {refreshButton}
            <Button
              onClick={() => setModal("create")}
              className="w-11 h-11 !p-0"
            >
              <Plus size={20} aria-hidden="true" />
              <span className="sr-only">Novo monitor</span>
            </Button>
          </>
        }
      />

      <div className="hidden md:flex md:flex-row gap-4 md:justify-between md:items-center mb-7">
        <h1 className="text-pg-h1 font-medium text-pg-texto my-0">Monitores</h1>
        <div className="flex items-center gap-3">
          {updatedAt && (
            <span
              className="text-pg-caption text-pg-texto-2 whitespace-nowrap"
              aria-live="off"
            >
              Atualizado {timeAgo(updatedAt, now)}
            </span>
          )}
          {refreshButton}
          {monitors.length > 0 && (
            <Button
              variant="ghost"
              onClick={() => openSchedule()}
              className="inline-flex items-center gap-1.5 h-11 bg-pg-superficie"
            >
              <Wrench size={16} aria-hidden="true" />
              Agendar manutenção
            </Button>
          )}
          <Button
            onClick={() => setModal("create")}
            className="inline-flex items-center gap-1.5 h-11"
          >
            <Plus size={16} aria-hidden="true" />
            Novo monitor
          </Button>
        </div>
      </div>

      {loading && (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      )}

      {error && (
        <p className="text-pg-ui text-pg-status-down mb-4" role="alert">
          {error}
        </p>
      )}
      {actionError && (
        <p className="text-pg-ui text-pg-status-down mb-4" role="alert">
          {actionError}
        </p>
      )}

      {!loading && !error && monitors.length === 0 && (
        <div className="text-center py-16 px-4 rounded-pg-card border border-dashed border-pg-linha text-pg-texto-2">
          <ThemedImage
            light={logo}
            dark={logoInvertido}
            alt=""
            width={40}
            height={40}
            className="mx-auto mb-3"
          />
          <p className="font-medium text-pg-texto mb-1.5">
            Nenhum monitor ainda
          </p>
          <p className="text-pg-ui mb-5">
            Monitore um site, uma porta TCP ou um job agendado.
          </p>
          <Button
            onClick={() => setModal("create")}
            className="inline-flex items-center gap-1.5"
          >
            <Plus size={16} aria-hidden="true" />
            Novo monitor
          </Button>
        </div>
      )}

      {monitors.length > 0 && (
        <>
          <StatusBanner monitors={monitors} counts={counts} />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4 md:mb-5">
            <div
              role="group"
              aria-label="Filtrar monitores"
              className="no-scrollbar flex flex-nowrap overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap md:overflow-visible gap-2"
            >
              {shownFilters.map((f) => {
                const on = active.key === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(f.key)}
                    className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-full border text-pg-ui transition-colors duration-150 focus-visible:outline-2 focus-visible:outline focus-visible:outline-pg-ciano ${
                      on
                        ? "bg-pg-ativo border-pg-ativo text-pg-ativo-texto"
                        : "bg-pg-superficie border-pg-linha text-pg-texto hover:bg-pg-hover"
                    }`}
                  >
                    {f.label} ({filterCount(f)})
                  </button>
                );
              })}
            </div>
            <div className="relative sm:w-[280px]">
              <Search
                size={16}
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-pg-texto-2"
              />
              <input
                type="search"
                aria-label="Buscar por nome ou endereço"
                placeholder="Buscar por nome ou endereço"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-9 pr-9 py-2.5 rounded-pg-control text-pg-ui text-pg-texto bg-pg-superficie border border-pg-linha placeholder:text-pg-texto-2 [&::-webkit-search-cancel-button]:appearance-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-pg-texto-2 hover:text-pg-texto hover:bg-pg-hover focus-visible:outline-2 focus-visible:outline focus-visible:outline-pg-ciano"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <ul className="md:hidden flex flex-col gap-3">
            {visible.map((m) => (
              <MonitorCard key={m.id} monitor={m} now={now} />
            ))}
            {visible.length === 0 && (
              <li className="py-10 text-center text-pg-ui text-pg-texto-2">
                {emptyMessage}
              </li>
            )}
          </ul>

          <div className="hidden md:block rounded-pg-card border border-pg-linha bg-pg-superficie">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">
                Monitores, ordenados por gravidade
              </caption>
              <thead>
                <tr className="bg-pg-destaque text-pg-caption text-pg-link">
                  <th
                    scope="col"
                    className="px-5 py-3 font-medium rounded-tl-pg-card"
                  >
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Monitor
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3 font-medium hidden lg:table-cell whitespace-nowrap"
                  >
                    Últimos 30 checks
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3 font-medium hidden md:table-cell text-right whitespace-nowrap"
                  >
                    Uptime 24 h
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3 font-medium hidden md:table-cell text-right"
                  >
                    Resposta
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3 font-medium hidden sm:table-cell whitespace-nowrap"
                  >
                    Último check
                  </th>
                  <th scope="col" className="px-5 py-3 rounded-tr-pg-card">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((m) => (
                  <MonitorRow
                    key={m.id}
                    monitor={m}
                    now={now}
                    onEdit={openEdit}
                    onToggle={handleToggle}
                    onDelete={openDelete}
                    onSchedule={openSchedule}
                  />
                ))}
                {visible.length === 0 && (
                  <tr className="border-t border-pg-linha">
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-pg-ui text-pg-texto-2"
                    >
                      {emptyMessage}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-5 py-3 border-t border-pg-linha text-pg-caption text-pg-texto-2">
              <span>Ordenado por gravidade: fora do ar primeiro.</span>
              <span className="flex gap-4" aria-hidden="true">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-3 rounded-[1px] bg-pg-status-up" />{" "}
                  no ar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-3 rounded-[1px] bg-pg-status-down" />{" "}
                  fora do ar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-3 rounded-[1px] bg-pg-linha" /> sem
                  dados
                </span>
              </span>
            </div>
          </div>
        </>
      )}

      {modal === "create" && (
        <Modal title="Novo monitor" onClose={closeModal}>
          <MonitorForm
            onSubmit={handleCreate}
            onCancel={closeModal}
            loading={saving}
          />
        </Modal>
      )}

      {modal === "maintenance" && (
        <MaintenanceModal
          monitors={monitors}
          initialIds={selected ? [selected.id] : []}
          onClose={closeModal}
          onCreated={refetch}
        />
      )}

      <MonitorModals
        modal={modal}
        selected={selected}
        onModalChange={setModal}
        onSelectedChange={setSelected}
        onClose={closeModal}
        onSaved={refetch}
        onDeleted={refetch}
      />
    </div>
  );
}
