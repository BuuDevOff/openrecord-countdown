# OR Countdown : guide d'utilisation

[In English](guide.md)

## L'ajouter à une scène

Installez le plugin et activez-le dans **Réglages > Plugins**. Dans Production,
choisissez **Ajouter une source > Plugin**, puis **OR Countdown**. Les réglages de
la source sont ceux qui suivent. Ajoutez la source une autre fois pour un autre
compte à rebours : chacune a ses propres réglages.

## Ce qu'il affiche

| Affiche | Ce qu'il fait |
|---|---|
| Compte à rebours d'une durée | des minutes et secondes réglées jusqu'à 0 |
| Compte à rebours jusqu'à une heure ou une date | jusqu'à `20:30`, `20h30`, `8:30 pm`, `2027-01-31` ou `2027-01-31 20:30` |
| Chronomètre | compte à partir de 0 |
| Horloge | l'heure de cet ordinateur, sur 24 ou 12 heures |

**Une heure** est la prochaine : aujourd'hui, ou demain si elle est passée. Une fois
atteinte, le message reste une heure, puis le compte à rebours vers le lendemain
commence. À 20:35, `20:30` affiche donc le message et non 23 heures.

**Une date** s'écrit année, mois, jour. Si elle est passée, le message s'affiche. Un
texte qui n'est ni une heure ni une date affiche `--:--`.

Un jour ou plus s'écrit `2 j 03:15:00` avec les textes français, et `2 d` avec les
autres.

## Textes

**Ça commence bientôt**, **De retour bientôt** et **Bientôt la fin**, en français et
en anglais, donnent un titre et un message de fin. Choisissez **Les miens** pour
écrire les deux. Sans titre, rien n'est affiché au-dessus ; sans message, le compte
reste sur `00:00`.

Un chronomètre et une horloge n'ont un titre que si les textes sont les vôtres.

## Minuteurs et raccourcis

Il y a trois minuteurs. Une source suit celui que vous choisissez : prenez le même
dans deux scènes pour y avoir le même temps, et un autre pour un compte à part.

Chaque minuteur a trois actions, auxquelles vous pouvez donner un raccourci :

- **démarrer ou mettre en pause** ; un compte terminé repart ;
- **remettre au début** : un minuteur qui tournait continue à partir de là ;
- **une minute de plus** ; un compte terminé reçoit une minute.

Elles ne changent rien à une horloge ni à un compte jusqu'à une heure.

**Démarre** dit quand un minuteur commence :

- **À chaque apparition à l'écran** : depuis le début, dès que la source a quitté
  l'écran plus de 3 secondes. Celui qu'il faut pour « de retour bientôt ».
- **À la première apparition à l'écran** : il continue ensuite, vu ou non, jusqu'à ce
  que vous le remettiez au début.
- **Avec son raccourci** : il vous attend, aussi après une remise au début.

Un minuteur est gardé quand OpenRecord se ferme. En pause, il l'est encore. S'il
tournait, il a continué entre-temps ; s'il est terminé, il repart à la prochaine
apparition, sauf s'il démarre avec un raccourci ou une seule fois. Un chronomètre
n'est jamais terminé : mettez-le en pause ou remettez-le au début.

## Aspect

- **Taille** : des chiffres de 72, 144 ou 216 pixels. Prenez la plus proche de votre
  besoin, puis redimensionnez la source dans la scène.
- **Police** : grasse, fine, étroite ou décontractée.
- **Style** : simple, ou avec une ombre, un contour ou une lueur. Le contour et la
  lueur ont la couleur de la progression.
- **Progression** : une barre ou un anneau pour le temps qui reste. Pour un
  chronomètre et une horloge, elle se remplit une fois par minute.
- **Fond** : la couleur de votre choix ; rendez-la transparente pour n'en avoir
  aucun.
