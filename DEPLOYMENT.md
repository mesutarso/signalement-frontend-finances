# Frontend — Coolify

## Déploiement automatique

Dans **SIGNALEMENT FACNO / production**, l’application **Frontend Signalements - Production** suit la branche `production/serveur-2` du [dépôt frontend](https://github.com/mesutarso/signalement-frontend-finances). Dans **Git Source**, conserver `HEAD` comme **Commit SHA**. Dans **Advanced → Auto deploy**, sélectionner **Deploy on push (webhooks)**.

Pour une livraison commune, attendre que le nouveau backend soit opérationnel avant de pousser sur cette branche. Vérifier dans **Deployment Logs** que le commit déployé correspond au commit publié. Contrôler ensuite la [connexion](https://signalement-facno.io/connexion), le tableau de bord et le menu **Paiements** avec un compte habilité.

## Configuration du serveur 2

L’application utilise le `Dockerfile` à la racine et le port interne `3000`. Le contrôle de santé utilise `/connexion`. L’image d’exécution inclut curl.

La variable `BACKEND_URL=http://signalements-backend-prod:8080` reste côté serveur sur le réseau privé. Ne jamais la préfixer par `NEXT_PUBLIC_`. Seul le frontend reçoit le domaine public de l’application.
