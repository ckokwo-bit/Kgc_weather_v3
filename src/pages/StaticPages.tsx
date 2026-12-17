import { PageRoute } from '../types/weather';

export function LegalPage({ onNavigate }: { onNavigate: (r: PageRoute) => void }) {
  return (
    <article className="mx-auto max-w-[780px] px-6 py-16 space-y-8">
      <div className="border-b border-[rgba(244,241,232,0.08)] pb-6">
        <span className="editorial-label">Informations légales</span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
          Mentions <em>légales</em>
        </h1>
      </div>

      <section className="space-y-3 text-sm text-[#c8c4b8] leading-relaxed">
        <h2 className="font-editorial text-2xl text-[#f4f1e8]">Éditeur de la plateforme</h2>
        <p>
          KGC Weather est édité par <strong className="text-[#f4f1e8]">KGC Technologies</strong>. Contact officiel :{' '}
          <span className="mono text-[#d4a574]">ckokwo@gmail.com</span>.
        </p>
      </section>

      <section className="space-y-3 text-sm text-[#c8c4b8] leading-relaxed">
        <h2 className="font-editorial text-2xl text-[#f4f1e8]">Sources météorologiques</h2>
        <p>
          Les relevés horaires, journaliers et de géocodage proviennent des modèles atmosphériques ouverts fournis par Open-Meteo, enrichis par l’analyseur de précipitations KGC.
        </p>
      </section>

      <section className="space-y-3 text-sm text-[#c8c4b8] leading-relaxed">
        <h2 className="font-editorial text-2xl text-[#f4f1e8]">Responsabilité</h2>
        <p>
          Les indices et recommandations vestimentaires ou d’activités sont fournis à titre indicatif pour accompagner l’organisation quotidienne.
        </p>
      </section>

      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="editorial-link text-xs uppercase tracking-widest text-[#d4a574]"
      >
        Retour au bulletin
      </button>
    </article>
  );
}

export function PrivacyPage({ onNavigate }: { onNavigate: (r: PageRoute) => void }) {
  return (
    <article className="mx-auto max-w-[780px] px-6 py-16 space-y-8">
      <div className="border-b border-[rgba(244,241,232,0.08)] pb-6">
        <span className="editorial-label">Données &amp; Respect</span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#f4f1e8] mt-3">
          Politique de <em>confidentialité</em>
        </h1>
      </div>

      <section className="space-y-3 text-sm text-[#c8c4b8] leading-relaxed">
        <h2 className="font-editorial text-2xl text-[#f4f1e8]">Stockage local des préférences</h2>
        <p>
          Vos villes favorites, unités (°C / °F), créneaux du planificateur et points de missions sont enregistrés localement sur votre navigateur sans suivi publicitaire tiers.
        </p>
      </section>

      <section className="space-y-3 text-sm text-[#c8c4b8] leading-relaxed">
        <h2 className="font-editorial text-2xl text-[#f4f1e8]">Géolocalisation</h2>
        <p>
          L’accès à votre position GPS n’est déclenché que sur action explicite (« Me localiser ») afin de charger les prévisions de votre zone.
        </p>
      </section>

      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="editorial-link text-xs uppercase tracking-widest text-[#d4a574]"
      >
        Retour au bulletin
      </button>
    </article>
  );
}

export function NotFoundPage({ onNavigate }: { onNavigate: (r: PageRoute) => void }) {
  return (
    <div className="mx-auto max-w-[680px] px-6 py-28 text-center space-y-6">
      <span className="editorial-kicker">Erreur 404</span>
      <h1 className="font-editorial text-6xl text-[#f4f1e8]">
        Horizon <em>introuvable</em>
      </h1>
      <p className="text-sm text-[#c8c4b8]">
        La page demandée n’existe pas ou a été déplacée dans une autre édition.
      </p>
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="rounded-full bg-[#f4f1e8] px-6 py-3 text-xs font-medium text-[#0a0908] hover:bg-[#c96442] hover:text-[#f4f1e8] transition-colors"
      >
        Revenir à l’accueil
      </button>
    </div>
  );
}
