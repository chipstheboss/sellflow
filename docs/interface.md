# Interface SellFlow

La page publique présente les étapes d’une commande COD. Les espaces commerçant, agent et administrateur disposent d’une navigation dédiée et d’en-têtes communs. Sur ordinateur, la barre latérale se réduit. Sur tablette et téléphone, elle s’ouvre dans un panneau accessible au clavier. La recherche réutilise les filtres de commandes dans l’espace métier et le filtre d’entreprises dans l’administration.

Le thème initial suit le système. La préférence choisie et l’état de la barre latérale sont conservés par navigateur. Les couleurs sémantiques sont définies dans `app/globals.css`. Tailwind et les composants dans `components/ui` partagent ces couleurs. Le catalogue français `lib/ui/fr.ts` rassemble la navigation, les thèmes, les confirmations et les écrans publics. Les libellés métier restent dans leurs tables de statuts et les composants de formulaire.

Les tableaux larges se parcourent au clavier dans leur propre zone de défilement. Les dialogues natifs restituent le focus après fermeture. Les animations sont réduites lorsque le système le demande. Les accès explicitement refusés affichent l’écran **Accès refusé** et les ressources introuvables restent masquées derrière l’écran **Page introuvable**.

## Visuel

`public/sellflow-preparation.png` a été créé avec l’outil ImageGen intégré. Prompt utilisé :

> Photorealistic-natural editorial hero photograph, portrait 4:5 crop for the right-hand image of SellFlow, a professional French-language payment-on-delivery SaaS website. A North African small-business merchant in a midnight-blue overshirt, hands placing a blank white shipping label onto a neat medium kraft parcel at a practical dispatch workbench. A few stacked parcels, soft side light, dark blue-green workshop in the background, warm cardboard, restrained emerald accent. Mid-distance composition with natural action in the central/lower area, genuine editorial photography, no logos, no legible writing, no watermarks, no on-image UI.

## Recette

`tests/e2e/interface.spec.ts` ouvre les pages publiques et privées avec les sessions jetables de `SELLFLOW_INTERFACE_TEST_FIXTURES`. Il vérifie les largeurs 360, 768 et 1 440 px, la recherche, le menu, le focus, les deux thèmes, les erreurs et l’image. Axe contrôle les critères WCAG A/AA automatisables sur les pages à 1 440 px et sur la liste de commandes en mode sombre. Les parcours métier restent couverts par les scénarios Playwright existants.
