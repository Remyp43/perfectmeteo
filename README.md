# Météo croisée

Un site de prévisions pour **toutes les communes de France**. Il croise cinq modèles : Météo-France (AROME et ARPEGE), ECMWF, ICON, GFS et UKMO. Pour chaque jour, il affiche la médiane des modèles, l'écart entre eux et un indice de confiance. Il ajoute aussi un avis expertisé rédigé pour chaque secteur.

Le site s'installe sur un téléphone Android comme une vraie application, avec son icône sur l'écran d'accueil. Il garde la dernière prévision pour fonctionner hors ligne.

Il n'a besoin d'aucun serveur : la page interroge directement Open-Meteo pour les prévisions et geo.api.gouv.fr pour la recherche de communes. Les prévisions se mettent à jour toutes seules, avec un cache de 30 minutes.

## Contenu

| Fichier | Rôle |
|---|---|
| `index.html` | La page et son style |
| `app.js` | Recherche de commune, appel des modèles, calcul du consensus, affichage |
| `bulletins.json` | L'avis Météo croisée : l'analyse du jour par département, avec une note pour chaque jour |
| `manifest.webmanifest`, `sw.js`, `icons/` | Ce qui rend le site installable sur Android et utilisable hors ligne |

## Mettre le site en ligne (gratuit, environ 5 minutes)

**Option la plus simple : Netlify Drop**
1. Va sur https://app.netlify.com/drop
2. Glisse le dossier `meteo-croisee` entier dans la page.
3. Netlify te donne une adresse en `https://…netlify.app`. Le site est en ligne. Tu peux ensuite choisir un nom plus parlant dans les réglages, ou brancher ton propre nom de domaine.

**Option GitHub Pages**
1. Crée un dépôt sur GitHub et dépose-y le contenu du dossier.
2. Dans Settings > Pages, choisis la branche `main` et le dossier racine.
3. Le site est publié à l'adresse `https://ton-compte.github.io/nom-du-depot/`.

Le site doit être servi en **https** (c'est le cas sur ces deux services). Sans https, il ne s'installe pas sur Android. Ouvert directement depuis le disque (en double-cliquant sur le fichier), il ne marche pas non plus.

## L'installer sur Android

1. Ouvre l'adresse du site dans Chrome sur le téléphone.
2. Menu ⋮ > « Installer l'application » ou « Ajouter à l'écran d'accueil ».
3. L'icône apparaît avec les autres applications. Le site s'ouvre alors en plein écran, sans barre d'adresse.

## Le publier sur le Google Play Store (facultatif)

1. Va sur https://www.pwabuilder.com et colle l'adresse du site.
2. Choisis « Android ». PWABuilder génère un paquet `.aab` signé, prêt pour le Play Store.
3. Crée un compte développeur Google Play (25 $ une fois), puis importe le paquet dans la Play Console.
4. Ajoute le fichier `assetlinks.json` fourni par PWABuilder dans un dossier `.well-known/` du site. Sans lui, l'application affiche une barre d'adresse.

## Mettre à jour l'avis Météo croisée

Le site lit `bulletins.json` à chaque ouverture. Chaque avis contient :
- `deps` : les départements concernés ;
- `publie` : la date de mise à jour ;
- `titre` et `points` : 3 à 5 points d'analyse ;
- `jours` : une phrase par date, affichée dans le détail du jour correspondant.

Un avis de plus de 4 jours n'est plus affiché. Pour mettre à jour, il suffit de remplacer le fichier sur l'hébergement.

## Comment le consensus est calculé

- **Températures** : médiane des modèles disponibles ce jour-là. Open-Meteo corrige déjà l'altitude du lieu.
- **Pluie** : avec quatre modèles ou plus, le plus sec et le plus arrosé sont écartés. Le site affiche la fourchette des autres.
- **Neige** : médiane du cumul de neige des modèles.
- **Confiance** :
  - Point de départ : vert jusqu'au surlendemain, orange jusqu'à J+5, rouge au-delà.
  - On perd un cran quand les maximales divergent de plus de 5 °C, ou qu'un modèle annonce plus de 2,5 fois la pluie d'un autre.
  - Météo-France ne va qu'à 4 jours environ, ICON et UKMO à 7. Au-delà de J+7, seuls ECMWF et GFS restent : c'est forcément une tendance.

## Points d'attention avant une ouverture au public

- **Conditions d'Open-Meteo** : l'API gratuite est réservée à un usage non commercial, dans la limite d'environ 10 000 appels par jour. Avec de la publicité, un abonnement ou beaucoup de visiteurs, il faut prendre un abonnement Open-Meteo, ou héberger soi-même leur logiciel, qui est libre. La mention « Open-Meteo.com (CC BY 4.0) » doit rester visible : elle est déjà dans le pied de page.
- **Vigilance** : le site renvoie vers la carte de vigilance Météo-France du département. Pour afficher la couleur directement, il faut une clé gratuite de l'API Vigilance sur https://portail-api.meteofrance.fr. Cette clé ne doit pas apparaître dans la page : il faut donc un petit relais côté serveur, par exemple une fonction Netlify.
- **Observations en temps réel** : même chose. Les données des stations Météo-France sont sur le même portail et demandent aussi un relais.
