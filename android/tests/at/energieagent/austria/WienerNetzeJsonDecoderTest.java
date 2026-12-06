package at.energieagent.austria;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Random;

public final class WienerNetzeJsonDecoderTest {
    static int checks;
    static final WienerNetzeJsonDecoder DECODER=new WienerNetzeJsonDecoder();
    static void check(boolean b){if(!b)throw new AssertionError("json-boundary");checks++;}
    static void rejects(String text)throws Exception{try{DECODER.decode(text);throw new AssertionError("accepted-invalid-json");}catch(WienerNetzeJsonDecoder.InvalidJson expected){checks++;}}
    static String repeat(String text,int n){StringBuilder out=new StringBuilder();for(int i=0;i<n;i++)out.append(text);return out.toString();}
    public static void main(String[] args)throws Exception{
        Map<?,?> m=(Map<?,?>)DECODER.decode("{\"a\":[1,-0.25,1e2,null,true,false,\"ä\\uD83C\\uDFE0\"],\"b\":{}}");
        List<?> a=(List<?>)m.get("a");check(a.size()==7&&new BigDecimal("-0.25").equals(a.get(1))&&"ä🏠".equals(a.get(6)));
        for(String bad:new String[]{"","null","true","1","{}x","{}{}","[1,]","{\"x\":1,}","{\"x\":1,\"x\":2}",
            "{\"x\":1,\"\\u0078\":2}","[01]","[+1]","[.1]","[1.]","[1e]","[1e1000]","[NaN]","[Infinity]",
            "[\"\\uD800\"]","[\"\\uDC00\"]","[\"\\x41\"]","[\"\n\"]","/*x*/[]","\uFEFF[]"})rejects(bad);
        rejects(repeat("[",18)+"0"+repeat("]",18));rejects("[\""+repeat("a",4097)+"\"]");
        rejects("["+repeat("0,",30000)+"0]");rejects(repeat(" ",1024*1024+1));
        // Deterministic bounded hostile corpus: no disk, network or JavaScript execution.
        Random random=new Random(1764);String alphabet="{}[]:\",\\0123456789truefalsenull \n<>@$";
        for(int i=0;i<10000;i++){StringBuilder b=new StringBuilder();for(int n=random.nextInt(256);n>0;n--)b.append(alphabet.charAt(random.nextInt(alphabet.length())));
            try{Object result=DECODER.decode(b.toString());check(result instanceof Map||result instanceof List);}
            catch(WienerNetzeJsonDecoder.InvalidJson expected){checks++;}}
        for(int i=0;i<1000;i++)check(((Map<?,?>)DECODER.decode("{\"value\":0.125,\"unit\":\"KWH\",\"quality\":\"VAL\"}")).size()==3);
        System.out.println("PASS strict JSON attack/stress boundary: "+checks+" checks (10000 hostile, 1000 valid iterations)");
    }
}
