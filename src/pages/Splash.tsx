import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Leaf } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

/**
 * Splash screen com animação de entrada e fade out.
 * Aguarda a restauração da sessão (`loading`) antes de redirecionar.
 */
export default function Splash() {
  const { loading } = useAuth();
  const navigate = useNavigate();
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    if (loading) return;
    // Tempo mínimo para mostrar a marca + sair com fade
    const tFade = setTimeout(() => setFadeOut(true), 700);
    const tNav = setTimeout(() => {
      navigate("/", { replace: true });
    }, 1100);
    return () => {
      clearTimeout(tFade);
      clearTimeout(tNav);
    };
  }, [loading, navigate]);

  return (
    <main
      className={`min-h-screen flex flex-col items-center justify-center px-6 text-primary-foreground transition-opacity duration-300 ${
        fadeOut ? "opacity-0" : "opacity-100"
      }`}
      style={{ background: "var(--gradient-primary)" }}
    >
      <div className="w-24 h-24 rounded-3xl bg-white/10 flex items-center justify-center mb-6 animate-[scale-in_0.5s_ease-out]">
        <Leaf className="w-14 h-14 text-gold" />
      </div>
      <h1 className="text-4xl font-extrabold tracking-tight animate-fade-in">
        Fazenda Digital
      </h1>
      <p className="text-sm opacity-80 mt-2 animate-fade-in [animation-delay:100ms]">
        Gestão Pecuária Inteligente
      </p>

      <div className="mt-10 flex gap-1.5">
        <span className="w-2 h-2 rounded-full bg-white/80 animate-bounce [animation-delay:-0.3s]" />
        <span className="w-2 h-2 rounded-full bg-white/80 animate-bounce [animation-delay:-0.15s]" />
        <span className="w-2 h-2 rounded-full bg-white/80 animate-bounce" />
      </div>
    </main>
  );
}
