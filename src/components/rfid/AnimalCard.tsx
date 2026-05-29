import { Beef, Calendar, Scale, MapPin, Tag, Wheat } from "lucide-react";
import { motion } from "framer-motion";

interface Animal {
  id: string;
  brinco: string;
  rfid_brinco: string | null;
  sexo: string;
  categoria: string | null;
  raca: string | null;
  peso_atual: number | null;
  status: string;
  data_nascimento: string | null;
}

/**
 * Cartão premium em "takeover": ocupa toda a área central, brinco gigante,
 * faixa lateral colorida por sexo, KPIs em grade 2x2, sombra elegante.
 */
export default function AnimalCard({ animal }: { animal: Animal }) {
  const femea = animal.sexo === "femea";
  const idade = animal.data_nascimento ? calcularIdadeMeses(animal.data_nascimento) : null;
  const idadeTxt =
    idade === null ? "—" : idade < 24 ? `${idade} m` : `${Math.floor(idade / 12)}a ${idade % 12}m`;

  return (
    <motion.section
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 280, damping: 26 }}
      className="relative overflow-hidden rounded-[28px] bg-card border border-border/60 shadow-[0_20px_60px_-20px_hsl(var(--primary)/0.25)]"
    >
      {/* Faixa lateral por sexo */}
      <span
        aria-hidden
        className={`absolute left-0 top-0 bottom-0 w-1.5 ${femea ? "bg-pink-400" : "bg-sky-500"}`}
      />

      {/* Topo: foto/ícone grande + brinco gigante */}
      <div className="px-6 pt-7 pb-5 flex items-start gap-5">
        <div className="relative shrink-0">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-primary/15 to-secondary-brand/15 text-primary flex items-center justify-center ring-1 ring-primary/10">
            <Beef className="w-10 h-10" strokeWidth={2} />
          </div>
          <span
            className={`absolute -bottom-1 -right-1 w-7 h-7 rounded-full text-sm font-extrabold flex items-center justify-center ring-2 ring-card ${
              femea ? "bg-pink-100 text-pink-700" : "bg-sky-100 text-sky-700"
            }`}
            aria-label={animal.sexo}
          >
            {femea ? "♀" : "♂"}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
            Brinco
          </p>
          <p className="font-extrabold leading-none tracking-tight tabular-nums text-foreground text-[44px] sm:text-[56px]">
            #{animal.brinco}
          </p>
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            {animal.categoria && (
              <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-primary/10 text-primary text-xs font-bold">
                <Wheat className="w-3.5 h-3.5" /> {animal.categoria}
              </span>
            )}
            {animal.raca && (
              <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-muted text-muted-foreground text-xs font-bold">
                {animal.raca}
              </span>
            )}
            <span
              className={`inline-flex items-center h-7 px-2.5 rounded-full text-xs font-bold ${
                animal.status === "ativo"
                  ? "bg-success/10 text-success"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {animal.status}
            </span>
          </div>
        </div>
      </div>

      {/* KPIs grandes */}
      <div className="px-6 pb-6 grid grid-cols-2 gap-3">
        <Kpi
          icon={<Scale className="w-4 h-4" />}
          label="Peso atual"
          value={animal.peso_atual ? `${animal.peso_atual}` : "—"}
          unit={animal.peso_atual ? "kg" : ""}
        />
        <Kpi
          icon={<Calendar className="w-4 h-4" />}
          label="Idade"
          value={idadeTxt}
        />
        <Kpi
          icon={<Tag className="w-4 h-4" />}
          label="RFID"
          value={animal.rfid_brinco ? "Vinculado" : "Sem RFID"}
          tone={animal.rfid_brinco ? "success" : "muted"}
        />
        <Kpi
          icon={<MapPin className="w-4 h-4" />}
          label="Localização"
          value="No pasto"
        />
      </div>
    </motion.section>
  );
}

function Kpi({
  icon,
  label,
  value,
  unit,
  tone = "default",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
  tone?: "default" | "success" | "muted";
}) {
  const valueColor =
    tone === "success" ? "text-success" : tone === "muted" ? "text-muted-foreground" : "text-foreground";
  return (
    <div className="rounded-2xl bg-muted/40 px-4 py-3 border border-border/40">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        <span className="text-[10px] uppercase tracking-[0.18em] font-bold">{label}</span>
      </div>
      <p className={`mt-1.5 font-extrabold tabular-nums leading-none ${valueColor}`}>
        <span className="text-2xl">{value}</span>
        {unit && <span className="ml-1 text-sm text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}

function calcularIdadeMeses(dataIso: string): number {
  const nascimento = new Date(dataIso);
  const agora = new Date();
  const meses = (agora.getFullYear() - nascimento.getFullYear()) * 12 + (agora.getMonth() - nascimento.getMonth());
  return Math.max(0, meses);
}
