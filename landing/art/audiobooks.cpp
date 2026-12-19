#include "studio.hpp"

namespace studio {
void compose(Scene& s, uint32_t seed) {
    s.height = s.knob("frame", 5.6, 4, 8);
    double turn = s.knob("turn", -.37, -.8, .8);
    auto pose = [=](V p) { return rz(rx(ry(p, turn), .29), -.055); };
    auto cloth = [&](V color) {
        return s.paint([=](V p,V) {
            double weave = noise(p*160 + V{double(seed),0,0}) - .5;
            return Surface{color*(1+.06*weave), .62, 0, .09, {.026*weave, .03*weave, 0}};
        });
    };
    int pine = cloth({.025,.135,.094}), jade = cloth({.026,.205,.116});
    int ochre = cloth({.69,.263,.032}), sage = cloth({.37,.63,.42});
    int blue = cloth({.049,.16,.19}), coral = cloth({.69,.16,.085});
    int gilt = s.solid({{1,.66,.22},.3,.55});
    int ivory = s.solid({{1,.88,.61},.35,.1});
    int paper = s.paint([](V p,V) {
        double grain = noise({p.x*2,p.y*5,p.z*96});
        return Surface{V{.86,.72,.46}*(.78+.20*grain),.74};
    });

    // Rounded rectangular solids with different corner and edge radii.
    auto block = [&](int mat,V center,V r,double corner,double angle=0.,V pivot=V{},double lean=0.) {
        s.patch(mat,128,32,[=](double u,double v) {
            double a=(u==1 ? 0 : u*tau), b=(v-.5)*pi;
            double z=spow(sin(b),.22), f=(v==0 || v==1) ? 0 : spow(cos(b),.22);
            auto edge = [=](double x) { return std::abs(x)<1e-12 ? 0. : spow(x,corner); };
            V q{r.x*edge(cos(a))*f, r.y*edge(sin(a))*f, r.z*z};
            return pose(pivot+rz(rx(center+q,lean),angle));
        },true);
    };
    // Back board and tab, folded base, and a row of books with rounded spines.
    block(pine,{0,-.15,-.82},{2.21,1.61,.082},.115);
    block(pine,{-1.28,1.40,-.82},{.93,.35,.081},.24);
    block(pine,{0,-1.65,0},{2.20,.15,.90},.18);
    auto volume = [&](V base,double a,double height,int binding) {
        auto part = [&](int mat,V p,V r,double round=.12) {
            block(mat,p,r,round,a,base);
        };
        double h=height*.5;
        part(paper,{0,h,0},{.28,h-.054,.585});
        for(double x : {-.308,.308}) part(binding,{x,h,0},{.04,h,.64});
        part(binding,{0,h,.585},{.35,h,.126},.12);
        for(double y : {height-.18,height-.255,height-.67})
            part(gilt,{0,y,.705},{.24,.014,.012},.54);
        part(gilt,{0,height-.46,.708},{.06,.075,.01},.96);
    };
    volume({-1.54,-1.48,0}, .04,3.43,ochre);
    volume({-.79,-1.48,0}, .0,3.09,blue);
    volume({-.04,-1.48,0},-.02,3.64,sage);
    volume({.72,-1.48,0},-.035,3.23,coral);
    volume({1.46,-1.48,0},-.14,3.48,ochre);

    // Tilt the cover forward. The inset badge, raised play mark and sound bars
    // share the same local coordinate system as the front board.
    auto front = [&](int mat,V p,V r,double corner) {
        block(mat,p,r,corner,0,{0,-.43,1.05},.15);
    };
    front(jade,{0,0,0},{2.26,1.37,.102},.14);
    front(pine,{0,0,.113},{.82,.82,.052},1);
    front(gilt,{0,0,.166},{.73,.73,.046},1);
    front(ivory,{0,0,.20},{.68,.68,.04},1);
    // A rounded triangle formed by a threefold radial curve.
    s.patch(pine,144,32,[=](double u,double v){
        double a=u*tau,b=(v-.5)*pi;
        double size=.353*spow(cos(b),.21);
        V p{size*(cos(a)+.23*cos(2*a)),size*(sin(a)-.23*sin(2*a)),.255+.046*spow(sin(b),.21)};
        return pose(V{0,-.43,1.05}+rx(p,.15));
    },true);
    for (int side : {-1,1}) {
        int i=0;
        for (double h : {.17,.33,.49,.24,.12}) {
            front(ivory,{side*(1.04+i*.19),0,.107},{.047,h,.039},.62);
            ++i;
        }
    }
}
}
