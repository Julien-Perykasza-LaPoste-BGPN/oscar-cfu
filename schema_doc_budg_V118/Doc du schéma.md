# Notes d'analyse du schéma CFU V118

## Objet

Ce répertoire contient un jeu de schémas XML Schema (XSD) pour un Compte Financier Unique. Le point d'entree est `CompteFinancierUnique.xsd`. Ce document est une aide de navigation pour les interventions futures; il ne remplace pas les annotations normatives des XSD.

## Organisation

- `CompteFinancierUnique.xsd` : racine du document CFU et assembleur des trois parties.
- `SchemaComptable/` : structure des états et lignes comptables, types communs et données par budget.
- `SchemaDocBudg/` : document budgétaire, budgets, lignes, annexes et types communs. Les nombreux `Class_*.xsd` modélisent les blocs et annexes métier.
- `Signatures/` : pages, entêtes et lignes de signature du CFU, avec les schémas de signature XML associés.
- `META-INF/schema.properties` : métadonnée présente, mais son contenu n'a pas été consulté lors de cette analyse.
- `../schema_doc_budg_V118.zip` : archive disponible à côté du répertoire; son contenu n'a pas été comparé aux fichiers décompressés.

## Assemblage du document

La racine déclare l'élément `CompteFinancierUnique` dans le namespace `http://www.minefi.gouv.fr/cp/demat/doccfu`. Son contenu est une séquence ordonnée :

1. `dc:DocumentComptable`, facultatif (namespace `http://www.minefi.gouv.fr/cp/demat/doccomptable`).
2. `db:DocumentBudgetaire`, facultatif (namespace `http://www.minefi.gouv.fr/cp/demat/docbudgetaire`).
3. `Signatures`, obligatoire et typé `TSignatures` dans le namespace CFU.

`TSignatures` contient une ou plusieurs `PageSignatures`. Chaque page peut porter une entête, une ligne et zéro ou plusieurs groupes de signature XML.

Dans la partie comptable, `DocumentComptable` contient un `EnteteComptable` puis au moins un `BudgetComptable`; chaque budget a au moins une `LigneComptable`. Dans la partie budgétaire, `DocumentBudgetaire` requiert `VersionSchema`, `EnTeteDocBudgetaire` et `Budget`; un budget comprend notamment son entête, son bloc, des informations générales et au moins une ligne budgétaire. Les annexes budgétaires sont facultatives.

## Dépendances et conventions

- Les imports depuis le schéma racine relient les deux namespaces des sous-documents; les types de signature du CFU sont ajoutés par `xs:include`.
- Les schémas d'un même namespace se composent principalement par `xs:include`; les chemins sont relatifs au fichier XSD qui les déclare.
- La signature XML utilise XMLDSig et XAdES, avec des schémas locaux sous `Signatures/xmldsig/` et `Signatures/xades/`. Le répertoire budgétaire embarque également ses propres schémas correspondants.
- Les éléments sont généralement qualifiés par namespace (`elementFormDefault="qualified"`). Pour les documents d'exemple ou les transformations, respecter les namespaces et la casse exacts des noms XML.
- `vc:minVersion="1.1"` est déclaré dans le schéma racine et dans plusieurs schémas comptables. Préférer un validateur compatible XSD 1.1; un outil limité à XSD 1.0 peut rejeter certaines déclarations ou ne pas valider le contrat attendu.

## Repères pour modifier ou valider

- Partir de `CompteFinancierUnique.xsd` pour valider un CFU complet; valider un sous-document seul demande de sélectionner l'entrée correspondante (`SchemaComptable/DocumentComptable.xsd` ou `SchemaDocBudg/DocumentBudgetaire.xsd`) et de conserver ses imports/includes relatifs.
- Les contraintes d'ordre proviennent des `xs:sequence`; une présence facultative est indiquée par `minOccurs="0"`. Ne pas déduire qu'une section est requise dans le CFU uniquement parce que son schéma local définit des champs obligatoires.
- Pour retrouver un champ, suivre le type indiqué par l'élément puis les includes de la classe concernée; les types simples communs se trouvent généralement dans `Simple_Type.xsd` ou les fichiers `Commun*.xsd` du sous-domaine.
- Une validation XSD vérifie la structure et les types déclarés, pas nécessairement les règles métier, les cohérences entre budgets, ni l'authenticité cryptographique des signatures.

## Limites de cette analyse

Le mémo décrit les points d'entrée et types examinés, pas l'inventaire exhaustif des éléments métier. La métadonnée `META-INF/schema.properties` et l'archive ZIP n'ont pas été inspectées; vérifier leur correspondance avant de les utiliser comme source de version ou de distribution.