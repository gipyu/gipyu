# Exécuter GIPYU sur votre ordinateur

[English](../README.md) · [Référence de l’API](api.md) · [Guide des tests](testing.md)

Pour essayer le chat sans rien installer, ouvrez [Model Lab](https://gipyu.app/lab?example=portrait) dans un navigateur compatible avec WebGPU. Vérifiez la taille du modèle à télécharger avant d’envoyer votre première question.

## 1. Préparer le projet

Installez Git, Node.js 22.13 ou une version ultérieure et npm. Ouvrez un terminal avec un interpréteur de commandes compatible POSIX, par exemple sous macOS ou Linux.

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

Vous pouvez déjà lancer les tests avec `npm test` et [exporter des images](#exporter-des-images) sans télécharger de modèle.

## 2. Démarrer le serveur local

Installez une version de [llama.cpp](https://github.com/ggml-org/llama.cpp) qui prend en charge votre GPU et les sockets de domaine Unix. Vérifiez que le répertoire de `llama-server` figure dans votre `PATH`. Choisissez une seule des deux options.

**Votre propre modèle.** Remplacez le chemin ci-dessous par celui d’un modèle de conversation au format GGUF provenant d’une source fiable.

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

**Modèle fourni en exemple.** La première commande utilise curl pour télécharger Qwen2.5-Coder 1.5B Q4_K_M (1,12 Go) et vérifier l’empreinte SHA-256 du fichier.

```sh
npm run model:sample
npm run models -- --port 4673
```

Laissez le terminal ouvert et posez une question dans le [Playground](http://127.0.0.1:4673/). GIPYU charge le modèle à la première requête et libère la mémoire après cinq minutes d’inactivité.

## 3. Vérifier l’utilisation du GPU

Après la première réponse, ouvrez un second terminal dans le dossier `gipyu`. L’exemple en [Python 3](../examples/chat.py) renvoie la réponse complète. Celui en [TypeScript](../examples/chat.ts) affiche le texte au fil de la génération.

```sh
curl --noproxy '*' http://127.0.0.1:4673/runtime
printf '%s\n' 'À quoi sert un GPU ?' | python3 examples/chat.py --port 4673
printf '%s\n' 'À quoi sert un GPU ?' | node --import tsx examples/chat.ts --port 4673
```

Dans la réponse de curl, comparez `layers` et `total`. Si les deux valeurs sont égales à 29, le GPU exécute les 29 couches du modèle. Chaque instance traite une seule requête d’inférence à la fois. En cas d’erreur HTTP 429, attendez la fin de la requête en cours.

**Confidentialité.** Les autres processus de votre ordinateur peuvent accéder à l’API locale sans authentification. Gardez le serveur sur `127.0.0.1`, sans l’exposer à Internet. Conservez les rapports d’évaluation dans un dossier privé, car ils contiennent les questions et les réponses. Pour arrêter le serveur, appuyez sur **Ctrl+C** dans le premier terminal.

## Exporter des images

Exécutez cette commande dans le dossier du projet. Elle fonctionne même si le serveur est arrêté.

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

Ouvrez `.work/chip-kit/picture.html` dans votre navigateur. Le fichier `manifest.json` indique les dimensions et le poids en octets des quatre versions WebP et des quatre versions JPEG. Choisissez un nouveau dossier de destination à chaque export. [Traiter un dossier d’images](images.md).
