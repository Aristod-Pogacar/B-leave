
import {
  Injectable,
  NotFoundException,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { CreateSecurityAccountDto } from './dto/create-security-account.dto';
import { EditSecurityAccountDto } from './dto/update-security-account.dto';
import { SecurityAccount, SecurityRole } from './entities/security-account.entity';
import { CreateSecurityAccountPageDto } from './dto/create-security-account-page.dto';
import { Site } from 'src/user/entities/user.entity';

@Injectable()
export class SecurityAccountService {
  constructor(
    @InjectRepository(SecurityAccount)
    private readonly securityAccountRepository: Repository<SecurityAccount>,
  ) { }

  // CREATE
  async create(createSecurityAccountDto: CreateSecurityAccountDto) {
    const { username, password } = createSecurityAccountDto;

    // Vérifier si le username existe déjà
    const existingAccount = await this.securityAccountRepository.findOne({
      where: { username, isActive: true },
    });

    if (existingAccount) {
      throw new ConflictException('Ce nom d’utilisateur existe déjà.');
    }

    // Hasher le mot de passe
    const hashedPassword = await bcrypt.hash(password, 10);

    const account = this.securityAccountRepository.create({
      ...createSecurityAccountDto,
      password: hashedPassword,
    });

    const savedAccount = await this.securityAccountRepository.save(account);

    // Ne jamais retourner le password
    const { password: _, ...result } = savedAccount;

    return result;
  }

  // FIND ALL ACTIVE
  async findAllActive() {
    const accounts = await this.securityAccountRepository.find({
      select: [
        'id',
        'name',
        'firstname',
        'username',
        'telephone',
        'email',
        'role',
        'site',
      ],
      where: { isActive: true },
      order: { name: 'ASC' },
    });

    return accounts.map(({ password, ...account }) => account);
  }

  // FIND ALL
  async findAll() {
    const accounts = await this.securityAccountRepository.find({
      select: [
        'id',
        'name',
        'firstname',
        'username',
        'telephone',
        'email',
        'role',
        'site',
      ],
      where: {
        isActive: false
      },
      order: { name: 'ASC' },
    });

    return accounts.map(({ password, ...account }) => account);
  }

  // FIND ONE
  async findOne(id: string) {
    const account = await this.securityAccountRepository.findOne({
      where: { id },
    });

    if (!account) {
      throw new NotFoundException('Compte introuvable.');
    }

    const { password, ...result } = account;

    return result;
  }

  // UPDATE
  async update(
    id: string,
    editSecurityAccountDto: EditSecurityAccountDto,
  ) {
    const account = await this.securityAccountRepository.findOne({
      where: { id },
    });

    if (!account) {
      throw new NotFoundException('Compte introuvable.');
    }

    // Vérifier l'unicité du username si celui-ci est modifié
    if (
      editSecurityAccountDto.username &&
      editSecurityAccountDto.username !== account.username
    ) {
      const existingAccount = await this.securityAccountRepository.findOne({
        where: { username: editSecurityAccountDto.username, isActive: true },
      });

      if (existingAccount) {
        throw new ConflictException(
          'Ce nom d’utilisateur est déjà utilisé.',
        );
      }
    }

    const updateData: Partial<SecurityAccount> = {
      ...editSecurityAccountDto,
    };

    // Hasher uniquement si un nouveau password est fourni
    if (editSecurityAccountDto.password) {
      updateData.password = await bcrypt.hash(
        editSecurityAccountDto.password,
        10,
      );
    } else {
      delete updateData.password;
    }

    Object.assign(account, updateData);

    const updatedAccount = await this.securityAccountRepository.save(account);

    const { password, ...result } = updatedAccount;

    return result;
  }

  // DESACTIVATE
  async desactivate(id: string) {
    const account = await this.securityAccountRepository.findOne({
      where: { id },
    });

    if (!account) {
      throw new NotFoundException('Compte introuvable.');
    }

    account.isActive = false

    await this.securityAccountRepository.save(account);

    return {
      message: 'Compte desactivé avec succès.',
    };
  }

  // REMOVE
  async remove(id: string) {
    const account = await this.securityAccountRepository.findOne({
      where: { id },
    });

    if (!account) {
      throw new NotFoundException('Compte introuvable.');
    }

    await this.securityAccountRepository.remove(account);

    return {
      message: 'Compte supprimé avec succès.',
    };
  }

  // async remove(id: string) {
  //     const account = await this.securityAccountRepository.findOne({
  //         where: { id },
  //     });

  //     if (!account) {
  //         throw new NotFoundException("Compte introuvable");
  //     }

  //     account.isActive = false;

  //     await this.securityAccountRepository.save(account);

  //     return {
  //         message: "Compte désactivé avec succès",
  //     };
  // }

  // LOGIN
  async login(username: string, password: string) {

    const account = await this.securityAccountRepository.findOne({
      where: { username, isActive: true },
    });

    if (!account) {
      throw new UnauthorizedException(
        'Nom d’utilisateur ou mot de passe incorrect.'
      );
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      account.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException(
        'Nom d’utilisateur ou mot de passe incorrect.'
      );
    }

    if (!account.isActive) {
      throw new UnauthorizedException(
        'Ce compte est désactivé.'
      );
    }

    const {
      password: _,
      ...result
    } = account;

    return result;
  }

  // CREER UN ADMINISTRATEUR SECURITYACCOUNT
  async createAdmin(dto: CreateSecurityAccountDto) {

    // Vérifier si le username existe déjà
    const existingAccount = await this.securityAccountRepository.findOne({
      where: {
        username: dto.username,
      },
    });

    if (existingAccount) {
      throw new ConflictException(
        'Ce nom d’utilisateur est déjà utilisé.'
      );
    }

    // Hasher le mot de passe
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Créer le compte avec le rôle ADMIN imposé
    const account = this.securityAccountRepository.create({
      name: dto.name,
      firstname: dto.firstname,
      username: dto.username,
      telephone: dto.telephone,
      email: dto.email,
      password: hashedPassword,
      role: SecurityRole.ADMIN,
    });

    const savedAccount = await this.securityAccountRepository.save(account);

    // Ne jamais retourner le mot de passe
    const { password, ...result } = savedAccount;

    return {
      message: 'Compte administrateur de sécurité créé avec succès.',
      account: result,
    };
  }

  // CREATION PAR LE SUPERADMIN
  async createBySuperAdmin(dto: CreateSecurityAccountPageDto) {

    // Vérifier le rôle
    if (!Object.values(SecurityRole).includes(dto.role)) {
      throw new BadRequestException('Invalid security role.');
    }

    // Vérifier le username
    const existing = await this.securityAccountRepository.findOne({
      where: {
        username: dto.username,
      },
    });

    if (existing) {
      throw new ConflictException(
        'This username is already used.'
      );
    }

    // Hasher le mot de passe
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Créer le compte
    const account = this.securityAccountRepository.create({
      name: dto.name,
      firstname: dto.firstname,
      username: dto.username,
      telephone: dto.telephone,
      email: dto.email,
      password: hashedPassword,
      role: dto.role,
      site: dto.site as Site,
    });

    const saved = await this.securityAccountRepository.save(account);

    const { password, ...result } = saved;

    return result;
  }


  // TROUVER UN COMPTE SANS MOT DE PASSE
  async findOneForManagement(id: string) {

    const account = await this.securityAccountRepository.findOne({
      where: { id },
      select: [
        'id',
        'name',
        'firstname',
        'username',
        'telephone',
        'email',
        'role',
        'site'
      ],
    });

    return account;
  }

}
