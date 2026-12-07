package at.energieagent.austria;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Small strict JSON boundary for the prepared native API adapter. No reflection,
 * object instantiation, URI resolution, file access or script evaluation. Duplicate
 * keys, lone surrogates, excessive numbers/nesting and resource exhaustion fail closed. */
final class WienerNetzeJsonDecoder implements WienerNetzeHttpsTransport.Decoder {
    static final int MAX_CHARS=1024*1024, MAX_DEPTH=16, MAX_NODES=30000, MAX_STRING=4096;
    static final class InvalidJson extends Exception { InvalidJson(){super("invalid-api-json");} }
    @Override public Object decode(String json) throws InvalidJson {
        return decodeBounded(json,100);
    }
    /** Fixed wider numeric scale for authenticated private-history payloads.
     * The ordinary API boundary remains at 100. No file/UI-selected limits and
     * no changes to lexical length, precision, nesting or allocation budgets. */
    Object decodePrivateHistoryBackup(String json) throws InvalidJson {
        return decodeBounded(json,400);
    }
    private Object decodeBounded(String json,int maximumScale)throws InvalidJson {
        if(json==null||json.length()>MAX_CHARS)throw new InvalidJson();
        Parser p=new Parser(json,maximumScale);Object result=p.value(0);p.ws();
        if(p.pos!=json.length()||(!(result instanceof Map)&&!(result instanceof List)))throw new InvalidJson();
        return result;
    }
    private static final class Parser {
        final String text;final int maximumScale;int pos,nodes;
        Parser(String text,int maximumScale){this.text=text;this.maximumScale=maximumScale;}
        void ws(){while(pos<text.length()&&(text.charAt(pos)==' '||text.charAt(pos)=='\r'||text.charAt(pos)=='\n'||text.charAt(pos)=='\t'))pos++;}
        boolean take(char c){if(pos<text.length()&&text.charAt(pos)==c){pos++;return true;}return false;}
        void need(char c)throws InvalidJson{if(!take(c))throw new InvalidJson();}
        Object value(int depth)throws InvalidJson{
            if(depth>MAX_DEPTH||++nodes>MAX_NODES)throw new InvalidJson();ws();
            if(pos>=text.length())throw new InvalidJson();char c=text.charAt(pos);
            if(c=='{'){
                pos++;Map<String,Object> out=new LinkedHashMap<>();ws();if(take('}'))return out;
                do{ws();if(pos>=text.length()||text.charAt(pos)!='"')throw new InvalidJson();String key=string();
                    if(out.containsKey(key))throw new InvalidJson();ws();need(':');out.put(key,value(depth+1));ws();
                    if(take('}'))return out;need(',');
                }while(true);
            }
            if(c=='['){pos++;List<Object> out=new ArrayList<>();ws();if(take(']'))return out;
                do{out.add(value(depth+1));ws();if(take(']'))return out;need(',');}while(true);
            }
            if(c=='"')return string();
            if(c=='t'){literal("true");return Boolean.TRUE;}if(c=='f'){literal("false");return Boolean.FALSE;}
            if(c=='n'){literal("null");return null;}return number();
        }
        void literal(String word)throws InvalidJson{if(!text.startsWith(word,pos))throw new InvalidJson();pos+=word.length();}
        boolean digit(){return pos<text.length()&&text.charAt(pos)>='0'&&text.charAt(pos)<='9';}
        BigDecimal number()throws InvalidJson{
            int start=pos;take('-');
            if(take('0')){if(digit())throw new InvalidJson();}
            else{if(!digit())throw new InvalidJson();while(digit())pos++;}
            if(take('.')){if(!digit())throw new InvalidJson();while(digit())pos++;}
            if(take('e')||take('E')){if(!take('+'))take('-');if(!digit())throw new InvalidJson();while(digit())pos++;}
            if(pos-start>40)throw new InvalidJson();
            try{BigDecimal n=new BigDecimal(text.substring(start,pos));if(n.precision()>32||Math.abs((long)n.scale())>maximumScale)throw new InvalidJson();return n;}
            catch(NumberFormatException e){throw new InvalidJson();}
        }
        int hex()throws InvalidJson{if(pos+4>text.length())throw new InvalidJson();int v=0;
            for(int i=0;i<4;i++){char c=text.charAt(pos++);int d=Character.digit(c,16);if(c>127||d<0)throw new InvalidJson();v=(v<<4)|d;}return v;}
        String string()throws InvalidJson{
            need('"');StringBuilder out=new StringBuilder();
            while(pos<text.length()){
                char c=text.charAt(pos++);if(c=='"'){validateSurrogates(out);return out.toString();}
                if(c<32)throw new InvalidJson();
                if(c=='\\'){
                    if(pos==text.length())throw new InvalidJson();c=text.charAt(pos++);
                    switch(c){case '"':case '\\':case '/':out.append(c);break;case 'b':out.append('\b');break;
                        case 'f':out.append('\f');break;case 'n':out.append('\n');break;case 'r':out.append('\r');break;
                        case 't':out.append('\t');break;case 'u':out.append((char)hex());break;default:throw new InvalidJson();}
                }else out.append(c);
                if(out.length()>MAX_STRING)throw new InvalidJson();
            }throw new InvalidJson();
        }
        void validateSurrogates(CharSequence s)throws InvalidJson{
            for(int i=0;i<s.length();i++){char c=s.charAt(i);if(Character.isHighSurrogate(c)){
                    if(++i>=s.length()||!Character.isLowSurrogate(s.charAt(i)))throw new InvalidJson();
                }else if(Character.isLowSurrogate(c))throw new InvalidJson();}
        }
    }
}
