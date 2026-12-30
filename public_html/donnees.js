// Copie de config.json, scores.csv et player.csv, pour ouvrir les pages directement depuis le disque (double-clic) :
// le navigateur ne leur laisse pas lire ces fichiers. Recréée à chaque import des scores, ou avec
// python3 scripts/sheet_to_scores.py --donnees. Ne pas la modifier à la main.
window.TN_DONNEES = {
  "config": {
    "league": {
      "title": "Valentino – T13 Winter Cup",
      "subtitle": "Tennis en double",
      "description": "Ligue de tennis en double de l'hiver 2026-2027 au Tennis 13, organisée par Valentino. Les matchs en simple ne sont pas comptés.",
      "language": "fr-CA"
    },
    "ranking": {
      "minimumSessions": 4,
      "minimumDuoSessions": 2
    },
    "points": {
      "start": 1000,
      "pointsPerSet": 32,
      "scale": 400,
      "marginBonusPerGame": 0.1,
      "partialSetWeight": 0.5
    },
    "data": {
      "scoresFile": "scores.csv",
      "playersFile": "player.csv",
      "googleSheet": "https://docs.google.com/spreadsheets/d/1DwUiUbViEP-NDv62zkSBMnZjtEo3WxoEd_00Yb3xvMk/edit?gid=1796550810#gid=1796550810",
      "googleSheetCsvExport": "https://docs.google.com/spreadsheets/d/1DwUiUbViEP-NDv62zkSBMnZjtEo3WxoEd_00Yb3xvMk/export?format=csv&gid=1796550810"
    },
    "app": {
      "version": "1.16",
      "date": "2026-12-29"
    }
  },
  "scores": "Date,Team A Player 1,Team A Player 2,Team B Player 1,Team B Player 2,Full Set 1 Score,Full Set 2 Score,Full Set 3 Score,Partial Set Score\n11/01/2026,Irfan,Bhigya,Val,Alberto,1-6,1-6,,\n11/02/2026,Val,Irfan,Randy,Steven,1-6,6-4,,\n11/04/2026,Val,Alberto,Rino,Irfan,1-6,6-1,,\n11/05/2026,Val,Carl,Irfan,Daniel,2-6,3-6,,\n11/06/2026,Val,,Bhigya,,6-2,,,\n11/06/2026,Rino,,Aram,,6-3,,,3-0\n11/06/2026,Val,Bhigya,Rino,Aram,4-6,,,0-4\n11/09/2026,Val,Irfan,Steven,Anthony,6-2,6-4,,\n11/10/2026,Val,Rino,Alberto,Carl,6-3,,,4-4\n11/12/2026,Val,Rino,Carl,Philippe,5-7,6-2,,\n11/13/2026,Val,Alberto,Steven,Etienne,6-3,,,5-3\n11/16/2026,Val,Rino,Philippe,Randy,0-6,6-4,,0-2\n11/17/2026,Val,Carl,Alberto,Anthony,6-3,6-2,,1-0\n11/19/2026,Val,Philippe,Daniel,Steven,6-3,6-2,,\n11/20/2026,Val,Anthony,Alberto,Bhigya,0-6,,,4-4\n11/23/2026,Val,Alberto,Anthony,Philippe,6-4,,,4-5\n11/26/2026,Val,Irfan,Carl,Philippe,2-6,2-6,,\n11/27/2026,Val,Alberto,Irfan,Anthony,6-3,6-2,,\n11/30/2026,Val,Irfan,Anthony,Philippe,4-6,,,4-3\n12/02/2026,Val,Irfan,Philippe,Carl,1-6,3-6,,2-2\n12/04/2026,Val,Bhigya,Alberto,Carl,5-7,,,1-5\n12/07/2026,Val,Stephane,Irfan,Anthony,6-2,6-3,,0-1\n12/08/2026,Val,Philippe,Carl,Alberto,7-5,,,3-2\n12/10/2026,Stephane,Philippe,Alberto,Carl,5-7,6-2,,\n12/14/2026,Val,David,Stephane,Anthony,6-4,,,2-2\n12/15/2026,Carl,Philippe,Rino,Alberto,6-2,7-5,,3-1\n12/16/2026,Val,David,Randy,Stephane,2-6,2-6,,2-4\n12/17/2026,Val,Alberto,Daniel,Philippe,5-7,,,3-4\n12/18/2026,Val,Stephane,Alberto,Rino,6-3,6-2,,\n12/21/2026,Val,David,Irfan,Anthony,7-5,,,5-3\n12/22/2026,Alberto,Carl,Stephane,Randy,7-6,2-6,6-3,\n12/27/2026,Val,Alberto,Stephane,Aram,4-6,2-6,,\n12/28/2026,Val,Irfan,Randy,Anthony,6-3,6-4,6-3,\n12/29/2026,Val,Irfan,Stephane,David,3-6,6-3,,5-4\n",
  "players": "Name,PlayerId\nIrfan,uqyea4\nBhigya,xpjmn9\nVal,u354vn\nAlberto,s7s9xw\nRandy,8b4adv\nSteven,jdjvhd\nRino,gecxga\nCarl,859u5k\nDaniel,nj2sjk\nAram,7m9a2q\nAnthony,txgnht\nPhilippe,qrumyj\nEtienne,fmxc6g\nStephane,5m8kbg\nDavid,gaq5ec\n"
};
