# Analyse du flux facture - mandat - bordereau

**Analyse au 14 novembre 2026**  
**Entité concernée :** ASA de la Petite Cholière  
**Objet :** exemple de mandat de dépense et de bordereau associé, dans le circuit PES V2 / Hélios.

## Sources examinées et limite

Les deux pièces jointes nommées `25B1M1 Mandat 1 Bordet Herault FACTURE ecopiege.doc` et `25B1 - Bordereau_1.doc` sont des documents Word binaires anciens (signature OLE/Compound File). Le contenu exploitable transmis ici ne comprend que leurs 128 premiers octets; les champs du mandat, le contenu de la facture et le détail du bordereau ne sont donc pas lisibles. Je ne peux pas confirmer leurs montants, leurs dates, les visas/signatures ni la concordance entre les documents.

Le compte de gestion 2025 fourni apporte seulement des totaux annuels et des lignes comptables, pas le détail de ces deux pièces : dépenses mandatées de 4 976,04 EUR, dont 4 926,18 EUR au chapitre 011 et 49,86 EUR au chapitre 65. Ces agrégats ne permettent pas d'identifier le mandat ni sa facture.

## Lecture fonctionnelle du circuit

Les intitulés des fichiers suggèrent un dossier composé d'une facture, d'un mandat de dépense et d'un bordereau d'émission. La séquence attendue est la suivante :

1. La facture du fournisseur est reçue et enregistrée dans le circuit de facturation applicable, notamment Chorus Pro lorsqu'il s'agit d'une facture électronique adressée à une entité publique.
2. La collectivité vérifie la commande ou l'engagement, le service fait, les données fournisseur, les montants et les pièces justificatives.
3. Le logiciel financier produit le mandat et l'inscrit dans un bordereau récapitulatif. Le total du bordereau doit correspondre à la somme des mandats qu'il regroupe.
4. Le mandat, le bordereau et les pièces justificatives ou leurs références sont transmis au comptable par le flux PES V2, avec la signature électronique requise.
5. Hélios traite le flux et les retours PES permettent de suivre la prise en charge, les éventuels rejets et le paiement.

Le mandat et le bordereau sont des pièces comptables transmises au comptable. La facture est une pièce justificative associée au mandat; elle ne se substitue ni au mandat ni au bordereau. Chorus Pro est le portail de facturation, alors que PES V2 est le protocole d'échange comptable avec Hélios.

## Contrôles à effectuer sur les pièces originales

| Contrôle | Éléments à rapprocher |
|---|---|
| Identification | Entité, budget, exercice, fournisseur, SIRET, numéro et date de facture |
| Engagement et service fait | Référence d'engagement/commande, objet, période ou date de service fait, validation interne |
| Calcul | Montants HT, TVA et TTC, retenues éventuelles, net à payer; cohérence entre facture et mandat |
| Imputation | Section, chapitre/article, fonction ou opération, compte et crédits disponibles |
| Mandat | Numéro, date, tiers bénéficiaire, mode de règlement et montant net mandaté |
| Bordereau | Numéro et date, nombre de mandats, total du bordereau, concordance avec les mandats qu'il récapitule |
| Pièces justificatives | Présence de la facture et des justificatifs requis, références/identifiants PES, lisibilité et rattachement au bon mandat |
| Transmission | Signature électronique, identifiant du flux, plateforme utilisée, accusé de réception et retours/rejets Hélios |
| Absence de doublon | Pas de double émission de mandat ou de double rattachement de la même facture |

## Points d'attention issus des autres documents fournis

- Le compte de gestion 2025 fait état de 4 976,04 EUR de mandats pour l'exercice; il ne constitue pas un justificatif du mandat isolé transmis en exemple.
- Au budget primitif 2026, le chapitre 011 est doté de 15 163 EUR. Les crédits détaillés comprennent notamment 12 883 EUR pour la voirie, 280 EUR d'assurance et 2 000 EUR d'honoraires. Le chapitre 65 est doté de 812,48 EUR.
- Ces crédits sont des autorisations budgétaires, pas des factures ou paiements réalisés. La dépense réelle ne pourra être confirmée qu'à partir du mandat, de la facture et du retour de prise en charge/paiement.
- Les pièces originales étant illisibles ici, aucun constat n'est porté sur leur conformité, leur montant ou la présence effective des pièces jointes.

## Suite nécessaire pour finaliser l'analyse documentaire

Pour vérifier le mandat et le bordereau eux-mêmes, il faut disposer de leurs pages lisibles (PDF ou DOCX exporté) ou des fichiers accessibles dans le dossier du projet. Les champs ci-dessus pourront alors être renseignés et les montants rapprochés. Ne pas conclure que les pièces sont conformes tant que cette lecture n'a pas été faite.

## Références de procédure

- [Le protocole d'échange standard (PES) — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/dematerialisation-des-comptes-locaux-et-open-data/dematerialisation-comptable-et-budgetaire/le-protocole-dechange-standard-pes)
- [Fiches pratiques PES V2, dont les mandats et pièces justificatives — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/gerer-les-finances-publiques-locales/dematerialisation-des-comptes-locaux-et-open-data/dematerialisation-comptable-et-budgetaire/fiches-pratiques-pour-le-passage-la-dematerialisation)
- [Le portail Hélios au service des collectivités — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/le-portail-helios-au-service-des-collectivites)
- [FAQ facturation électronique pour la gestion publique locale — portail des collectivités locales](https://www.collectivites-locales.gouv.fr/FAQ/faq-la-facturation-electronique-pour-la-gestion-publique-locale)
