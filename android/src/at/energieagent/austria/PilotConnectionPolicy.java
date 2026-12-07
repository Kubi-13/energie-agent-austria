package at.energieagent.austria;

/** Evidence gate for the separately packaged PRIVATE pilot. A LIVE developer
 * application is not evidence that its OAuth secrets are log.wien credentials.
 * No Intent, JS, preference, environment variable or UI checkbox can open this.
 * Change only in a separately reviewed build after account-profile confirmation. */
final class PilotConnectionPolicy {
    static final String PACKAGE="at.energieagent.austria.pilot";
    static final String HISTORY_PROFILE="00000000000000000000000000000001";
    static boolean accountProfileConfirmed(){return false;}
    static void require(String packageName)throws Exception{
        if(!PACKAGE.equals(packageName)||!accountProfileConfirmed())throw new Exception("account-link-required");
    }
    private PilotConnectionPolicy(){}
}
