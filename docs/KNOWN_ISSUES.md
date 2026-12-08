# 🐞 Problèmes Connus — Sports Calendar

Bugs et limites **constatés et non encore corrigés**, avec leur impact visible, un contournement éventuel et l'issue de suivi.

- **Ce document ≠ `docs/EDGE_CASES.md`** : le registre décrit les invariants et leur couverture de tests. Ici, on consigne l'**impact pour l'utilisateur** et la marche à suivre en attendant le correctif.
- **Entrée** : bug découvert hors périmètre d'un ticket ➜ issue GitHub (`/create-issue`) + une ligne ici, dans le même diff.
- **Sortie** : issue corrigée et fusionnée ➜ retirer la ligne et promouvoir l'ID correspondant dans `docs/EDGE_CASES.md`.

---

## 📋 Registre

| ID | Domaine | Symptôme visible | Contournement | Edge cases | Suivi |
| :--- | :--- | :--- | :--- | :--- | :--- |
| KI-01 | Biathlon (IBU) | Aucune épreuve de biathlon : l'API répond 401 depuis certains réseaux (datacenters). | Tester depuis le homelab (commande dans `docs/sources.md`) puis `IBU_ENABLED=true`. | CON-14 | — |
| KI-02 | Esport (PandaScore) | Couverture partielle selon les jeux (ex. LoL limité à la LEC, Rocket League à un seul tournoi RLCS au moment du test). | Aucun : limite de la source gratuite. | — | — |
| KI-03 | Logos | Logos d'équipes absents si l'hôte de la source est bloqué par le réseau du client. | Repli automatique sur une pastille neutre (Liste) ou sur les initiales (fenêtre de détail). | WEB-13 | — |
| KI-04 | Web (Liste) | Les cartes de la Liste affichent un bouton « Regarder » (stream principal), alors que les liens de visionnage sont hors périmètre (CLAUDE.md §8). Constaté pendant #12, laissé tel quel ; absent de la fenêtre de détail. | Aucun nécessaire. | WEB-15 | à créer |
