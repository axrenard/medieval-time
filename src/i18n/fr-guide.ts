/** The game's guide (Menu › Guide du jeu): one chapter per subject, paragraphs separated by a blank line. */
export const frGuide: Record<string, string> = {
  'guide.title': 'Guide du jeu',
  'guide.open': 'Guide du jeu',
  'guide.intro': 'Vous êtes le chef d’un petit hameau. À vous de le faire grandir, saison après saison, jusqu’à devenir une ville… et peut-être un royaume.',

  'guide.start.title': 'Premiers pas',
  'guide.start.text': 'Le temps passe tout seul : les boutons en haut à droite règlent la vitesse, et la barre d’espace met le jeu en pause ou le relance.\n\nLa barre du haut montre vos réserves et ce qu’elles gagnent ou perdent chaque jour : surveillez la nourriture et le bois avant l’hiver.\n\nLe petit encart de l’Ancienne, Ermengarde, donne les premiers objectifs. On peut le passer.',

  'guide.people.title': 'Villageois et métiers',
  'guide.people.text': 'Chaque villageois a un nom, un âge, une famille et une humeur. Les enfants deviennent adultes à 14 ans.\n\nDans Villageois › Métiers, vous choisissez combien de fermiers, de bûcherons, de chasseurs… travaillent. Chaque métier a besoin de son bâtiment, qui fixe le nombre de places.\n\nLes adultes sans métier bâtissent les chantiers en cours : gardez quelques bras libres quand vous construisez.\n\nToucher un villageois ou un bâtiment sur la carte ouvre sa fiche.',

  'guide.life.title': 'Nourriture, hiver et bonheur',
  'guide.life.text': 'Les champs ne donnent rien l’hiver : faites des réserves à l’automne. Les chasseurs et les terres fertiles aident. Repère : quand les greniers tiennent 8 jours de ce que le village mange (une saison), il fête les moissons à l’automne.\n\nAprès chaque hiver, un village heureux (bonheur 55 et plus) où personne n’a faim attire de nouveaux venus : 3, et un de plus par tranche de 10 points de bonheur au-dessus, s’il y a des lits libres.\n\nL’hiver, chaque foyer brûle du bois : sans bois, le froid rend malade et tue.\n\nLe bonheur dépend de la nourriture, du toit, du chauffage, de la chapelle, du puits, des fêtes et des besoins de chaque couche d’habitants. Un village malheureux travaille moins, perd des habitants, et peut se révolter.',

  'guide.build.title': 'Bâtir',
  'guide.build.text': 'Construire ouvre les bâtiments par usage : habitat, nourriture, matières, ateliers, foi et défense, aménagement. Une étiquette indique ceux du rang suivant ; les autres viendront plus tard. Après une pose, on peut en poser un autre à la suite, jusqu’à « Terminé ».\n\nUn bâtiment se pose sur vos terres (la frontière en pointillés). Certains ont leurs exigences : un champ sur la terre fertile, une carrière ou une mine près des rochers, un port ou un moulin à papier au bord de l’eau.\n\nLes logements fixent la population : cabanes, puis maisons, maisons de pierre et hôtels, qu’on peut aussi agrandir depuis leur fiche.\n\nUn sentier mène de la route royale à la place : on ne bâtit pas dessus. La palissade se bâtit comme un chantier, en partant de sa porte sur le sentier ; toucher la porte ouvre sa fiche.\n\nAménagement : défricher une zone en glissant d’un coin à l’autre (un bois par arbre, une pierre par rocher), dessiner ou effacer des chemins de la même façon, et jeter des ponts de bois. Pendant ces outils, deux doigts déplacent la carte. Un bâtiment que personne ne peut plus rejoindre à pied porte un panneau rouge.',

  'guide.events.title': 'Événements et fêtes',
  'guide.events.text': 'Des événements arrivent au fil des saisons : le jeu s’arrête, vous choisissez, et la chronique s’en souvient. Certains choix laissent des marques durables (une cloche, une relique, une réputation…), des rentes ou des charges chaque saison, ou ouvrent un bâtiment nouveau (une école, un pont, un hospice…), marqué « nouveau » dans Construire. Tout est listé dans la page Village.\n\nConstruire › Fêtes : offrir une fête, une messe ou une procession remonte le moral, au prix de nourriture, de bière ou d’écus.',

  'guide.ranks.title': 'Du hameau au royaume',
  'guide.ranks.text': 'Hameau → village : 20 habitants, une chapelle, un entrepôt et un premier hiver passé. La lettre du roi arrive alors (10 écus de chancellerie).\n\nVillage → bourg : rattacher les trois villages voisins, par l’alliance (union) ou par la force (conquête).\n\nBourg → ville : 80 habitants, une enceinte de pierre, une église, trois maisons des corporations et un conseil des bourgeois. L’objectif s’affiche dans Village › Domaine.\n\nVille → royaume : un arsenal, puis prendre la capitale. Soumettre d’abord les autres villes est conseillé : chaque ville libre aide la capitale.',

  'guide.village.title': 'Le village',
  'guide.village.text': 'Les voisins se montrent : on peut commercer, offrir des présents, s’allier, marier, réclamer des terres ou faire un raid (Diplomatie).\n\nUn voisin belliqueux devient vite hostile, puis vient piller de lui-même : gardes, palissade et alliés font la force qui le repousse.\n\nLe territoire s’agrandit : défricher les communs ou acheter des terres au roi (Village › Domaine).\n\nNouveaux métiers : laine, drap, bière, fer, forge, moulin. Les artisans des maisons veulent du drap et de la bière.',

  'guide.bourg.title': 'Le bourg',
  'guide.bourg.text': 'Le marché permet d’acheter et de vendre par lots ; les prix bougent avec vos ventes. La halle, sur la route royale, donne de meilleurs prix.\n\nLes bourgeois des maisons de pierre veulent aussi du pain, et paient un impôt que fixe le conseil, une fois la charte obtenue.\n\nLe crieur, les serfs rachetés au roi, la foire franche et le faubourg échangent des écus contre de nouveaux habitants. Une fois le faubourg bâti, on peut en fonder un second, plus cher.',

  'guide.city.title': 'La ville',
  'guide.city.text': 'Le bouton Carte montre le royaume : ses quatre villes (le port marchand, la ville forte, la ville minière et la capitale) et vos villages.\n\nLes villages du domaine livrent chaque saison des écus ou une ressource de base. Réglez leur impôt, faites-leur des dons, nommez un prévôt (Village › Villages). Malmenés, ils se révoltent.\n\nLes caravanes partent de la fiche d’une ville : on vend et on achète par lots de 10 (5 outils), selon ce que vous avez en réserve. Une escorte de soldats ou de gardes réduit le risque de pillage.\n\nLes notables, logés à l’hôtel, veulent des épices (achetées), du papier et des fourrures.\n\nLe domaine s’agrandit par plus grands morceaux : deux fois plus de cases à chaque défrichage ou achat, pour deux fois le prix. Un entrepôt peut s’agrandir en grand entrepôt (sa fiche).',

  'guide.war.title': 'L’armée et la guerre',
  'guide.war.text': 'La caserne entraîne des soldats, qui valent deux gardes et usent du fer. L’arsenal les réforme (ils valent davantage) et amène un capitaine.\n\nUne campagne se lance depuis la fiche d’une ville : préparation, bataille, siège. Vous choisissez combien de soldats et de gardes partent : ceux qui restent défendent la ville. Une ville vaincue paie tribut, puis vous est soumise. Une défaite peut amener l’ennemi devant vos murs.\n\nLe roi lève parfois vos soldats pour ses propres guerres : les envoyer, payer, ou refuser.',

  'guide.save.title': 'Sauvegardes',
  'guide.save.text': 'Il y a trois emplacements de sauvegarde, à choisir sur l’accueil. La partie se sauvegarde seule à chaque saison, et avec le bouton du menu.\n\n« Retour à l’accueil » sauvegarde avant de quitter. Les sauvegardes restent dans ce navigateur : elles disparaissent si vous effacez ses données.',
};
