import { Construction, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import BottomNav from "@/components/BottomNav";
import { getRouterDescription, type BackendRouter } from "@/lib/backend-registry";

/**
 * Tela completa exibida quando uma feature ainda não tem backend.
 * Substitui o uso de mocks silenciosos por um aviso honesto ao usuário.
 */
export default function UnavailableState({
  router,
  title,
  icon,
}: {
  router: BackendRouter;
  title: string;
  icon?: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-8 pb-4 sm:px-10 bg-card border-b border-border">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gold/10 flex items-center justify-center text-gold">
            {icon ?? <Construction className="w-6 h-6" />}
          </div>
          <div>
            <h1 className="text-3xl font-extrabold text-foreground">{title}</h1>
            <p className="text-sm text-muted-foreground">Em breve</p>
          </div>
        </div>
      </header>

      <section className="max-w-3xl mx-auto px-4 sm:px-8 pt-8">
        <article className="bg-card border border-gold/30 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-gold/10 flex items-center justify-center mb-5">
            <Construction className="w-10 h-10 text-gold" />
          </div>

          <span className="inline-block px-3 py-1 rounded-full bg-gold/15 text-gold text-xs font-bold uppercase tracking-wide">
            Em desenvolvimento
          </span>

          <h2 className="text-xl font-extrabold text-foreground mt-4">
            Esta funcionalidade ainda não está disponível
          </h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
            {getRouterDescription(router)}
          </p>
          <p className="text-xs text-muted-foreground mt-3 max-w-md mx-auto">
            A interface já está pronta. Aguardando liberação no servidor da
            Fazenda Digital. Você será notificado quando estiver no ar.
          </p>

          <Link
            to="/menu"
            className="inline-flex items-center gap-2 mt-6 h-11 px-5 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary-light transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar ao menu
          </Link>
        </article>
      </section>

      <BottomNav />
    </main>
  );
}
