export class Constants {

  public static readonly FORMAT = class {
    public static readonly DATE: string = 'dd/MM/yyyy HH:mm:ss';
  }

  public static readonly SESSION_STORAGE = class {
    // Legacy JWT keys are only referenced to purge them during the cookie migration.
    public static readonly AUTH_TOKEN: string = 'jwt';
    public static readonly AUTH_EXPIRATION: string = 'jwt_expires';
    public static readonly USER: string = 'user';
  }

  public static readonly AUTH = class {
    public static readonly MODE_HEADER: string = 'X-Kendo-Auth-Mode';
    public static readonly COOKIE_MODE: string = 'cookie';
    public static readonly CSRF_COOKIE: string = 'XSRF-TOKEN';
    public static readonly CSRF_HEADER: string = 'X-XSRF-TOKEN';
  }

  public static readonly PATHS = class {
    public static readonly REGISTRY = class {
      public static readonly ROOT: string = 'registry';
      public static readonly CLUBS: string = 'clubs';
      public static readonly PARTICIPANTS: string = 'participants';
    }
    public static readonly TOURNAMENTS = class {
      public static readonly ROOT: string = 'tournaments';
      public static readonly LIST: string = 'list';
    }
    public static readonly ADMINISTRATION = class {
      public static readonly ROOT: string = 'administration';
      public static readonly USERS: string = 'users';
      public static readonly TENANTS: string = 'tenants';
      public static readonly REGISTRATION_REVIEWS: string = 'registration-reviews';
    }
    public static readonly HELP = class {
      public static readonly ROOT: string = 'help';
      public static readonly WIKI: string = 'wiki';
      public static readonly ABOUT: string = 'about';
      public static readonly LICENSE: string = 'license';
    }
    public static readonly PROFILE = class {
      public static readonly ROOT: string = 'profile';
      public static readonly LANGUAGE: string = 'language';
      public static readonly PASSWORD: string = 'password';
      public static readonly LOGOUT: string = 'logout';
    }


    public static readonly QUERY = class {
      public static readonly EXPIRED: string = 'expired';
      public static readonly LOGOUT: string = 'logout';
    }
  }

  public static readonly PASSWORDS = class {
    public static readonly MIN_LENGTH = 12
    public static readonly MAX_LENGTH = 25
  }
}
