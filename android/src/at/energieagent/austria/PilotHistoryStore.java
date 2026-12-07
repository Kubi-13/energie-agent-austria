package at.energieagent.austria;

/** Encrypted REAL history persistence seam, independently testable with RAM blobs.
 * App-private Android files/Keystore are supplied by PilotHistoryStorage. */
final class PilotHistoryStore implements PilotHistory.Store {
    private final String profile;
    private final EncryptedStore encrypted;
    PilotHistoryStore(String profile,EncryptedStore.BlobStore blobs,EncryptedStore.KeyProvider keys) {
        if(profile==null||!profile.matches("[0-9a-f]{32}"))throw new IllegalArgumentException("pilot-history-profile");
        this.profile=profile;encrypted=new EncryptedStore(blobs,keys);
    }
    private PilotHistory.State checked(String encoded)throws Exception {
        PilotHistory.State state=PilotHistory.decode(encoded);
        if(state!=null&&!profile.equals(state.profile))throw new PilotHistory.Failure("history-profile-mismatch");return state;
    }
    private static PilotHistory.Failure failure(Exception error){return error instanceof PilotHistory.Failure?(PilotHistory.Failure)error:new PilotHistory.Failure("history-storage-unavailable");}
    @Override public synchronized PilotHistory.State read()throws Exception {try{return checked(encrypted.read());}catch(Exception error){throw failure(error);}}
    @Override public synchronized void write(PilotHistory.State state)throws Exception {
        if(state==null||!profile.equals(state.profile))throw new PilotHistory.Failure("history-profile-mismatch");
        try {
            checked(encrypted.read());String encoded=PilotHistory.encode(state);checked(encoded);encrypted.write(encoded);
            PilotHistory.State durable=checked(encrypted.read());
            if(durable==null||!state.toMap().equals(durable.toMap()))throw new PilotHistory.Failure("history-storage-unavailable");
        }catch(Exception error){throw failure(error);}
    }
    @Override public synchronized void remove()throws Exception {try{encrypted.remove();if(encrypted.read()!=null)throw new PilotHistory.Failure("history-storage-unavailable");}catch(Exception error){throw failure(error);}}
}
