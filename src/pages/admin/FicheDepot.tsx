import { Printer } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useParams } from 'react-router-dom'
import logoBlanc from '../../assets/logo/horizontal-blanc.svg'
import logoCouleur from '../../assets/logo/horizontal-couleur.svg'
import { Bouton } from '../../components/Bouton'
import { Carte, EnTetePage, Page } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import { fraisDiagnostic } from '../../donnees/diagnostic'
import { dateHeure, fcfa } from '../../donnees/format'
import { contact } from '../../mise-en-page/contact'
import { ImageTheme } from '../../theme/ImageTheme'
import facture from '../commande/commande.module.css'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './FicheDepot.module.css'

/**
 * Migration 0030 : fiche de dépôt à imprimer (une pour le client, une pour l'atelier) et étiquette à coller sur l'appareil.
 * Le code QR de l'étiquette ouvre le dossier dans l'administration ; celui de la fiche, le suivi du client.
 * Les remarques internes ne sont pas imprimées.
 */
export function FicheDepot() {
  const { code = '' } = useParams()
  const { dossiers } = useAdmin()
  const d = dossiers.find((x) => x.code === code)
  if (!d?.depot) return <PageIntrouvable />
  const depot = d.depot
  const suivi = `${location.origin}/client/suivi/${d.code}`
  const atelier = `${location.origin}/admin/dossiers?dossier=${d.code}`
  return (
    <Page serre>
      <EnTetePage
        fil={[{ libelle: 'Supervision dossiers', vers: `/admin/dossiers?dossier=${d.code}` }, { libelle: 'Fiche de dépôt' }]}
        titre={`Fiche de dépôt ${d.code}`}
        actions={
          <Bouton taille="large" onClick={() => print()}>
            <Printer size={16} aria-hidden="true" />
            Imprimer
          </Bouton>
        }
      />
      <Carte className={facture.facture}>
        <div className={facture.factureHaut}>
          <div>
            <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="" />
            <b>Hud Hud Business Services</b>
            <p>{contact.adresse}</p>
            <p>
              {contact.telephone} · WhatsApp {contact.whatsapp}
            </p>
          </div>
          <div>
            <p className={facture.surtitre}>Fiche de dépôt</p>
            <p className={facture.numero}>{d.code}</p>
            <p>Déposé le {dateHeure(depot.le)}</p>
          </div>
        </div>
        <hr />
        <dl className={facture.parties}>
          <div>
            <dt>Client</dt>
            <dd>{[d.client, d.telephone].filter(Boolean).join('\n')}</dd>
          </div>
          <div>
            <dt>Appareil</dt>
            <dd>{`${d.appareil} · ${d.service}\n${d.description}`}</dd>
          </div>
          <div>
            <dt>Reçu à l’atelier par</dt>
            <dd>{depot.par || 'Hud Hud Business Services'}</dd>
          </div>
        </dl>
        <section className={styles.bloc}>
          <h2>État de l’appareil à son arrivée</h2>
          <p>{depot.etat}</p>
        </section>
        <section className={styles.bloc}>
          <h2>Accessoires laissés</h2>
          {depot.accessoires.length ? (
            <ul>
              {depot.accessoires.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          ) : (
            <p>Aucun accessoire : l’appareil seul.</p>
          )}
        </section>
        <div className={styles.suivi}>
          <QRCodeSVG value={suivi} size={96} fgColor="#0b2545" title={`Suivi du dossier ${d.code}`} />
          <p>
            Suivez la réparation avec ce code QR ou sur {location.host}/client/suivi, code <b>{d.code}</b>. Présentez cette fiche pour
            récupérer l’appareil. Diagnostic : {fcfa(fraisDiagnostic(d.appareil))}, compris dans la réparation si vous acceptez le devis, seul
            dû si vous le refusez. Pensez à sauvegarder vos données : Hud Hud ne peut pas être tenu responsable de leur perte.
          </p>
        </div>
        <div className={styles.signatures}>
          <p>Signature du client</p>
          <p>Pour Hud Hud Business Services</p>
        </div>
        <p className={styles.decoupe}>✂ Étiquette à découper et à coller sur l’appareil</p>
        <div className={styles.etiquette}>
          <QRCodeSVG value={atelier} size={84} fgColor="#0b2545" title={`Dossier ${d.code} dans l’administration`} />
          <div>
            <b>{d.code}</b>
            <p>{d.client}</p>
            <p>
              {d.appareil} · déposé le {new Date(depot.le).toLocaleDateString('fr-FR')}
            </p>
            {depot.accessoires.length > 0 && <p>Avec : {depot.accessoires.join(', ')}</p>}
          </div>
        </div>
      </Carte>
    </Page>
  )
}
