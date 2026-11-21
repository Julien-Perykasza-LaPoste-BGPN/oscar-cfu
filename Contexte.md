# Contexte — généralisation du compte financier unique

**Recherche mise à jour le 14 novembre 2026**  
**Périmètre :** passage au compte financier unique (CFU) et dématérialisation des échanges comptables avec la DGFiP, avec un focus sur PES V2, Hélios et les factures.

## Synthèse

À compter de l'exercice budgétaire 2026, le compte administratif (CA) et le compte de gestion (CG) sont remplacés par le compte financier unique (CFU). Le CFU rassemble dans un même document les données et états nécessaires à l'approbation des comptes par l'organe délibérant.

Le CFU et PES V2 répondent à deux besoins distincts :

- **CFU :** produire et faire approuver le compte annuel de l'entité;
- **PES V2 / Hélios :** transmettre les opérations comptables et leurs pièces justificatives entre l'ordonnateur et le comptable public;
- **@CTES :** transmettre au préfet les documents budgétaires et les délibérations qui les approuvent;
- **Chorus Pro :** traiter les factures électroniques. Hélios et PES peuvent intervenir dans certains parcours de transmission ou de rattachement, mais PES n'est pas une plateforme de facturation.

## Besoins

1. Produire un compte annuel unique, cohérent entre les informations de l'ordonnateur et celles du comptable, et le soumettre à l'organe délibérant.
2. Mettre les budgets et documents budgétaires de l'entité en conformité avec le cadre harmonisé prévu pour la généralisation du CFU.
3. Transmettre de manière dématérialisée les documents budgétaires au représentant de l'État, selon les formats et circuits réglementaires.
4. Transmettre au comptable public les mandats, titres, bordereaux et pièces justificatives sous forme dématérialisée, avec une piste de contrôle exploitable.
5. Séparer le traitement des factures fournisseurs (factures entrantes) de l'émission des pièces comptables et des factures/avis destinés aux débiteurs.

## Contexte de l'application de saisie PES

Le projet vise une association syndicale autorisée (ASA) regroupant des copropriétaires immobiliers et ayant en charge des espaces verts partagés. La saisie et la préparation des pièces seront réalisées uniquement par des bénévoles, dont certains ne sont pas habitués à l'informatique. L'application doit donc privilégier un parcours guidé, des champs limités aux données nécessaires, des contrôles compréhensibles et la possibilité de reprendre une saisie inachevée.

Ordres de grandeur communiqués pour dimensionner la solution :

- 168 lots immobiliers;
- un budget associatif inférieur à 10 000 euros;
- environ dix factures fournisseurs par an.

Ce faible volume et les moyens limités plaident pour une application simple, portable et peu coûteuse, sans fonctionnalités de gestion comptable générale qui ne sont pas nécessaires à la préparation des fichiers PES.

## Objectifs

- Remplacer le doublon CA/CG par un compte annuel unique soumis au vote.
- Améliorer la lisibilité et la cohérence de l'information financière et faciliter son contrôle.
- Généraliser la dématérialisation de la chaîne budgétaire et comptable, réduire les échanges papier et rendre les transmissions traçables.
- Maintenir une distinction claire entre la préparation et l'approbation du CFU, la transmission des budgets au préfet et l'exécution quotidienne des recettes et dépenses via le comptable public.

## Cadre juridique et calendrier

- L'article 205 de la loi n° 2023-1322 du 29 décembre 2023 prévoit la généralisation du CFU aux entités publiques locales qu'il vise.
- L'ordonnance n° 2025-526 du 12 juin 2025 adapte les dispositions législatives et précise que ses dispositions s'appliquent à compter de l'exercice budgétaire 2026.
- Le décret n° 2025-1428 du 30 décembre 2025 précise les modalités réglementaires et entre également en vigueur à compter de l'exercice budgétaire 2026.
- Le portail officiel des collectivités indique qu'à partir de l'exercice 2026, l'approbation des comptes des collectivités, de leurs établissements et de leurs groupements est constituée par le vote du CFU.

Le périmètre exact dépend de la catégorie juridique de l'entité et des dispositions qui lui sont propres. La liste des organismes concernés et leurs éventuelles règles particulières doivent être vérifiées à partir de l'article 205 et des textes applicables à l'organisme considéré.

## Conditions et prérequis

### Cadre budgétaire et comptable

La production du CFU s'inscrit dans le régime budgétaire et comptable harmonisé sur celui des métropoles. Pour les collectivités concernées, le référentiel M57 constitue le cadre de référence; des adaptations et règles spécifiques subsistent selon la catégorie d'entité, la taille et la nature des budgets. Il faut donc confirmer le référentiel applicable à chaque budget de l'entité plutôt que déduire qu'un seul paramétrage vaut pour tous les budgets annexes ou établissements rattachés.

### Documents budgétaires et transmission au préfet

À partir de l'exercice 2026, les documents budgétaires visés par le CGCT sont transmis au préfet par voie numérique dans le circuit @CTES. Le portail officiel précise notamment que :

- les documents sont produits en XML conformément au schéma XSD national;
- le document budgétaire et la délibération qui l'approuve sont transmis simultanément;
- l'application TotEM permet de préparer des maquettes dématérialisées conformes au cadre en vigueur;
- les documents sont transmis dans les délais réglementaires après leur approbation.

Cette transmission concerne les documents budgétaires et leur contrôle de légalité. Elle ne passe pas par le flux PES V2 destiné aux échanges d'exécution comptable avec le comptable public.

### Utilisation de TotEM

TotEM (« Totalisation & Enrichissement des Maquettes ») est l'application gratuite mise à disposition par la DGCL pour préparer les documents budgétaires dématérialisés. Elle peut être installée sur le poste de l'utilisateur ou déployée en mode collaboratif sur un serveur interne; l'installation doit être préparée avec le service informatique. Certains logiciels financiers intègrent TotEM ou des fonctions équivalentes, à confirmer avec l'éditeur.

Le parcours opérationnel recommandé est le suivant :

1. **Choisir la maquette applicable** : vérifier l'exercice, le type de document et l'instruction budgétaire et comptable du budget (par exemple M57 ou M4). Utiliser la version de TotEM et les maquettes réglementaires à jour pour cet exercice; les évolutions annuelles peuvent modifier les données attendues et les contrôles.
2. **Importer les données financières** : importer dans TotEM le fichier XML produit par le logiciel financier. Contrôler que le budget, l'exercice, le référentiel et les montants importés sont les bons. Une importation correcte ne dispense pas de contrôler les données métier.
3. **Compléter le document** : renseigner ou enrichir les éléments qui ne viennent pas du système financier, notamment les états annexes, puis vérifier leur cohérence avec le budget et les pièces approuvées.
4. **Exécuter les contrôles** : corriger les anomalies signalées par TotEM et contrôler la maquette générée. TotEM vérifie la conformité des maquettes et permet leur visualisation en PDF, mais le contrôle de l'outil ne remplace ni la validation du contenu par les services ni le contrôle réglementaire.
5. **Faire valider avant le vote** : comparer le PDF avec le document soumis à l'organe délibérant, notamment les montants, annexes, exercice et référentiel. Le vote doit porter sur la version qui sera transmise.
6. **Sceller après le vote** : sceller le document adopté. Le scellement appose un horodatage électronique garantissant l'intégrité du document. En conséquence, toute correction ultérieure doit être traitée comme une nouvelle version à faire valider et sceller selon le circuit applicable; ne pas modifier silencieusement le document scellé.
7. **Exporter et transmettre** : télécharger le XML final et conserver avec lui la délibération correspondante et les éléments de preuve de transmission. Pour la transmission au préfet, le document budgétaire et la délibération qui l'approuve sont transmis simultanément dans @CTES, avec la matière 7.1 et la nature 5. Le XML doit respecter le schéma XSD national.

TotEM prépare, contrôle, visualise, scelle et exporte les documents; il ne faut pas confondre cet usage avec le service de télétransmission. La transmission au représentant de l'État requiert une solution homologuée vers @CTES et une convention avec le préfet. Le fichier destiné au comptable public suit le circuit de télétransmission comptable applicable, distinct du dépôt au préfet et du PES V2 utilisé pour l'exécution comptable. Vérifier avec l'opérateur, le comptable et l'éditeur les canaux effectifs, les pièces attendues et les accusés de réception à archiver.

### Préparation du CFU

Avant la mise en production, l'entité doit vérifier :

- le périmètre des budgets soumis au CFU et les éventuelles exceptions;
- le référentiel budgétaire/comptable appliqué à chacun de ces budgets;
- la capacité du logiciel financier à produire le CFU et ses états réglementaires;
- la capacité à générer, contrôler et transmettre les documents budgétaires dématérialisés;
- la version de TotEM et des maquettes XSD utilisée pour chaque exercice, et la répartition des rôles entre logiciel financier, TotEM et opérateur @CTES;
- la procédure de rapprochement du PDF soumis au vote avec le XML final scellé, ainsi que l'archivage des délibérations et accusés de transmission;
- la coordination entre ordonnateur, comptable public, éditeur logiciel et opérateur de télétransmission.

## Échanges opérationnels avec Hélios : PES V2

Hélios est l'application de gestion comptable et financière de la DGFiP pour le secteur public local. Le PES V2 est le protocole de données utilisé pour les échanges ordonnateur-comptable. Il couvre notamment les titres de recettes, les mandats de dépenses et leurs bordereaux récapitulatifs. Les pièces justificatives dématérialisées peuvent être transmises avec les pièces comptables selon les règles de dématérialisation applicables.

### Parcours type d'une dépense

1. La facture fournisseur est reçue dans le circuit de facturation applicable, généralement Chorus Pro lorsqu'il s'agit d'une facture électronique adressée à une entité publique.
2. L'entité vérifie le service fait, valide la dépense et traite la facture dans son logiciel financier.
3. Le logiciel produit le mandat et le bordereau correspondant au format PES V2; les pièces justificatives sont jointes ou référencées selon les spécifications PES et les règles de nommage applicables.
4. Le flux est signé électroniquement et transmis à Hélios, soit par une plateforme de télétransmission homologuée, soit par la passerelle du Portail Internet de la Gestion Publique (PIGP).
5. Hélios traite le flux. Les retours PES permettent notamment à l'ordonnateur de suivre les prises en charge, rejets, paiements et autres événements comptables.

La signature électronique permet la dématérialisation complète des pièces comptables; la politique de signature publiée par la DGFiP exige des signatures encodées en SHA-2 (256 bits). Les modalités précises (pièces jointes, référencement, signature, limites de fichiers et rejets) doivent être vérifiées dans la documentation PES et auprès de l'éditeur et du comptable public.

### Factures : distinction entre dépenses et recettes

- **Facture fournisseur reçue :** elle relève de Chorus Pro et du processus interne de validation. Le mandat de paiement et son bordereau sont transmis au comptable via PES V2; la facture ou les pièces justificatives associées accompagnent ou référencent ce flux selon les règles PES.
- **Facture/avis émis pour une recette :** le titre ou l'ORMC peut être associé à un ASAP (avis des sommes à payer) transmis via Hélios. Ce parcours n'est pas celui d'un mandat de dépense.
- **Évolution au 1er septembre 2026 :** pour les entités publiques locales assujetties à la TVA qui facturent des entreprises privées assujetties, le portail DGFiP décrit un parcours ASAP facturation électronique : les pièces de recettes sont transmises à Hélios avec un ASAP FE XML; la DGFiP effectue la conversion au format Factur-X attendu puis la transmission à Chorus Pro. Les échanges de factures au sein de la sphère publique restent distincts. Les spécifications et règles de gestion à jour doivent être validées avec l'éditeur et la DGFiP.

## Points à confirmer pour le projet

- Confirmer le statut juridique exact de l'association, son caractère d'ASA et son régime comptable, ainsi que l'applicabilité effective du PES V2 et, le cas échéant, du CFU/@CTES à cette entité. Ne pas déduire cette applicabilité du seul fait qu'il s'agit d'une ASA.
- Quel est le référentiel budgétaire/comptable applicable à chaque budget, et une transition ou adaptation est-elle encore nécessaire?
- Quel référentiel budgétaire/comptable est applicable à chaque budget, et une transition ou adaptation est-elle encore nécessaire?
- Les documents budgétaires et délibérations sont-ils déjà produits en XML et transmis via @CTES? L'outil TotEM est-il utilisé?
- Quel logiciel financier, opérateur de télétransmission ou accès PIGP est utilisé pour les flux PES V2?
- La chaîne facture fournisseur -> mandat -> pièces justificatives -> bordereau -> PES V2 -> Hélios est-elle opérationnelle, y compris les retours et rejets?
- L'entité émet-elle des factures soumises aux nouvelles obligations de facturation électronique depuis septembre 2026?

## Sources officielles

- [Le compte financier unique (CFU) — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/budget/le-compte-financier-unique-cfu)
- [Les documents budgétaires et leur dématérialisation — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/budget/les-documents-budgetaires)
- [Élaborer les documents budgétaires (TotEM) — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/budget/elaborer-les-documents-budgetaires-totem)
- [Présentation de TotEM — fonctionnalités et versions des maquettes — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/budget/elaborer-les-documents-budgetaires-totem/presentation)
- [Installer et configurer TotEM — guides officiels — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/budget/elaborer-les-documents-budgetaires-totem/installer-et-configurer-totem)
- [Rapport au Président de la République relatif à l'ordonnance n° 2025-526 — Légifrance](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000051725070)
- [Ordonnance n° 2025-526 du 12 juin 2025 — Légifrance](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000051725072)
- [Décret n° 2025-1428 du 30 décembre 2025 — Légifrance](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053229225)
- [Le protocole d'échange standard (PES) — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/dematerialisation-des-comptes-locaux-et-open-data/dematerialisation-comptable-et-budgetaire/le-protocole-dechange-standard-pes)
- [Fiches pratiques PES V2, dont les mandats et pièces justificatives — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/dematerialisation-des-comptes-locaux-et-open-data/dematerialisation-comptable-et-budgetaire/fiches-pratiques-pour-le-passage-la-dematerialisation)
- [Le portail Hélios au service des collectivités — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/le-portail-helios-au-service-des-collectivites)
- [FAQ facturation électronique pour la gestion publique locale — mise à jour du 29 juillet 2026](https://www.collectivites-locales.gouv.fr/FAQ/faq-la-facturation-electronique-pour-la-gestion-publique-locale)
- [Article 205 de la loi n° 2023-1322 — Légifrance](https://www.legifrance.gouv.fr/affichTexteArticle.do?cidTexte=JORFTEXT000048727345&idArticle=JORFARTI000048727566&categorieLien=cid)

---

*Note de cadrage : ce document résume les sources officielles consultées et ne remplace pas la vérification des textes consolidés ni la validation du circuit avec le comptable public, l'éditeur du logiciel et l'opérateur de télétransmission.*
