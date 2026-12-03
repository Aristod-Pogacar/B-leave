from config.config import db
 
class ManageUser(db.Model):
    id=db.Column(db.Integer, primary_key=True)
    idUser=db.Column(db.Integer, nullable=False)
    matricule=db.Column(db.Integer, nullable=False)
    site=db.Column(db.String(225), nullable=False)
    mdp=db.Column(db.String(512), nullable=False)
    mail=db.Column(db.String(225), nullable=False)
    role=db.Column(db.String(225), nullable=False)
    departement=db.Column(db.String(225))
    must_reset_password=db.Column(db.Boolean, default=True, nullable=False, server_default='1')
    def to_dict(self):
        return {
            'id':self.id,
            'matricule': self.matricule,
            'site': self.site,
            'idUser': self.idUser,
            'mail': self.mail,
            'mdp': None,
            'role': self.role,
            'departement': self.departement,
            'must_reset_password': self.must_reset_password
        }

from config.config import db
from sqlalchemy import event
from sqlalchemy.orm import attributes
 
SITE_USERNAME_PREFIXES = {
    'tana': 'AMAT',
    'abe1': 'AMAA',
    'abe2': 'LMAA',
}
 
 
def normalize_site(site):
    if site is None:
        return ''
    return str(site).strip().lower()
 
 
def build_username(site, matricule):
    if matricule is None:
        return None
    raw = str(matricule).strip()
    if not raw or raw == '0':
        return None
    prefix = SITE_USERNAME_PREFIXES.get(normalize_site(site))
    if not prefix:
        return None
    return f'{prefix}{raw}'
 
 
class User(db.Model):
    id=db.Column(db.Integer, primary_key=True)
    matricule=db.Column(db.Integer, nullable=False)
    username=db.Column(db.String(64), nullable=True, index=True)
    site=db.Column(db.String(225), nullable=False)
    nom=db.Column(db.String(225), nullable=False)
    prenom=db.Column(db.String(225), nullable=True)
    mail=db.Column(db.String(225), nullable=True)
    dateNaissance=db.Column(db.Date, nullable=False)
    matrimoniale=db.Column(db.String(225), nullable=False)
    Sexe=db.Column(db.String(225), nullable=False)
    adresse=db.Column(db.String(225), nullable=False)
    Telephone=db.Column(db.String(225), nullable=True)
    photo=db.Column(db.String(225), nullable=False)
 
    def to_dict(self):
        return {
            'id':self.id,
            'matricule':self.matricule,
            'username': self.username,
            'site':self.site,
            'nom':self.nom,
            'prenom':self.prenom,
            'mail': self.mail,
            'dateNaissance': self.dateNaissance,
            'matrimoniale': self.matrimoniale,
            'Sexe':self.Sexe,
            'adresse': self.adresse,
            'Telephone': self.Telephone,
            'photo':self.photo
        }
 
 
@event.listens_for(User, 'before_insert')
def _fill_username_on_insert(mapper, connection, target):
    if not target.username:
        target.username = build_username(target.site, target.matricule)
 
 
@event.listens_for(User, 'before_update')
def _fill_username_on_update(mapper, connection, target):
    state = attributes.instance_state(target)
    site_changed = state.attrs.site.history.has_changes()
    matricule_changed = state.attrs.matricule.history.has_changes()
 
    if not target.username:
        target.username = build_username(target.site, target.matricule)
    elif site_changed or matricule_changed:
        if not state.attrs.username.history.has_changes():
            target.username = build_username(target.site, target.matricule)
 